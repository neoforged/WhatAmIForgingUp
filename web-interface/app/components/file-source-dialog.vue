<template>
  <v-dialog v-model="showDialog" width="min(960px, calc(100vw - 32px))">
    <v-card :loading="loading" class="source-dialog-card">
      <v-card-item class="source-dialog-header">
        <template v-slot:prepend>
          <v-avatar size="44" rounded="10" color="secondary" variant="text">
            <v-icon :icon="fileIcons[fileExtension?.toLowerCase() ?? ''] ?? 'mdi-file-code-outline'" size="23" />
          </v-avatar>
        </template>
        <v-card-title class="source-dialog-title">
          {{ fileContent ? file?.file.name : 'Locating source' }}
        </v-card-title>
        <v-card-subtitle class="source-dialog-subtitle">
          {{ fileContent ? `${fileContent.split(/\r\n|\r|\n/).length} lines` : 'Resolving repository and branch' }}
        </v-card-subtitle>
      </v-card-item>

      <v-divider />

      <v-card-text class="source-dialog-content">
        <div v-if="sourceOptions.length" class="source-toolbar">
          <v-select
              v-model="selectedSource"
              :items="sourceOptions"
              label="Source"
              density="comfortable"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-source-repository"
              class="source-select"
          />
          <div class="source-actions">
            <v-btn
                v-if="fileLink"
                :href="fileLink"
                target="_blank"
                icon="mdi-open-in-new"
                variant="text"
                size="small"
                aria-label="View source on GitHub"
            />
          </div>
        </div>

        <v-alert
            v-if="error"
            type="error"
            variant="text"
            density="compact"
            class="source-error"
            :text="error"
        />
        <div v-if="error && binaryUrl && file?.file?.binaryExtractor" class="d-flex justify-center">
          <v-btn
              @click="selectedSource = 'decompile'"
              :text="`${decompAction} from binary instead`"
              :disabled="loading"
              color="primary"
              variant="flat"
              prepend-icon="mdi-code-json"
          />
        </div>

        <div v-if="!error && loading" class="loading-state">
          <v-progress-circular indeterminate color="primary" size="38" width="3" />
          <div>
            <strong>Loading source</strong>
            <span>This may take a moment.</span>
          </div>
        </div>

        <code-block
            v-if="fileContent"
            :code="fileContent"
            :language="fileExtension"
            :highlight-lines="highlightedLines"
            class="source-code"
        />
      </v-card-text>

      <v-divider />
      <v-card-actions class="source-dialog-actions">
        <v-spacer />
        <v-btn text="Close" @click="close" variant="tonal" />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import {useApolloClient} from "@vue/apollo-composable";
import {fetchWithVersion} from "~/utils/graphql-utils";
import {MOD_INFORMATION} from "~~/graphql-requests/mods";
import {downloadGitHubBranch, downloadZip, getBaseUrl, getGitHubBranches} from "~/utils/api-utils";
import JSZip from "jszip";
import CodeBlock from "~/components/code-block.vue";
import type {FileSelection} from "~/utils/utils";
const props = defineProps<{
  version?: string,
  selectedFile?: {
    mod: number,
    file: FileSelection
  }
}>()
const emit = defineEmits(["update:selectedFile"]);

const client = useApolloClient().client

const file = computed({
  get: () => props.selectedFile,
  set: (val) => emit("update:selectedFile", val)
});

const fileExtension = computed(() => {
  const split = props.selectedFile?.file?.name.split('.')
  return split ? split[split.length - 1] : undefined
})

const fileIcons = {
  java: 'mdi-language-java',
  json: 'mdi-code-json',
  kt: 'mdi-language-kotlin'
} as any

const showDialog = ref(false)
const loading = ref(false)
const error = ref(null as string | null)

type GitHubRepo = {
  owner: string
  repo: string
}

const repo = ref<GitHubRepo>()
const branches = ref(null as string[] | null)
const selectedSource = ref<string | null>(null)

const decompAction = computed(() => fileExtension.value == 'java' ? 'Decompile' : 'Read')

const sourceOptions = computed(() => {
  const options = (branches.value ?? []).map(branch => ({
    title: branch,
    value: `branch:${branch}`
  }))
  if (binaryUrl.value && file.value?.file?.binaryExtractor) {
    options.push({title: `${decompAction.value} from JAR`, value: 'decompile'})
  }
  return options
})

const fileContent = ref(null as string | null)
const highlightedLines = computed(() => {
  const content = fileContent.value
  if (!content || !props.selectedFile?.file.lineHighlighter) return []
  const result: number[] = []
  const lines = content.split(/\r\n|\r|\n/)
  for (let i = 0; i < lines.length; i++) {
    if (props.selectedFile.file.lineHighlighter(lines[i]!)) {
      result.push(i)
    }
  }
  return result
})
const fileLink = ref(null as string | null)

const binaryUrl = ref(null as string | null)

const extractGitHub = (url: string): GitHubRepo | null => {
  const match = url.match(/https:\/\/github\.com\/([\w-.]*)\/([\w-.]*)(\/.*)*/)
  if (match) {
    return {
      owner: match[1]!!,
      repo: match[2]!!
    }
  }
  return null
}

function reset() {
  error.value = null
  branches.value = null
  repo.value = undefined
  binaryUrl.value = null
  selectedSource.value = null
  fileContent.value = null
  fileLink.value = null
  binaryUrl.value = null
}

watch(file, newValue => {
  if (newValue == null) return

  showDialog.value = true
  loading.value = true
  reset()
  fetchWithVersion(client, MOD_INFORMATION, {
    ids: [newValue!.mod],
    includeDownloadUrl: true
  }, props.version!!)
      .then(result => {
        const mod = result?.gameVersion?._modInformation[0]!
        binaryUrl.value = mod.curseforge?.fileDownloadUrl ?? mod.modrinth?.fileDownloadUrl ?? null

        let repository: GitHubRepo | null = null;
        // First try the source links directly
        if (mod.curseforge?.sourceUrl) {
          repository = extractGitHub(mod.curseforge.sourceUrl)
        }
        if (repository == null && mod.modrinth?.sourceUrl) {
          repository = extractGitHub(mod.modrinth.sourceUrl)
        }

        // Next try the issues links
        if (repository == null && mod.curseforge?.issuesUrl) {
          repository = extractGitHub(mod.curseforge.issuesUrl)
        }
        if (repository == null && mod.modrinth?.issuesUrl) {
          repository = extractGitHub(mod.modrinth.issuesUrl)
        }

        // And if all fails, try to extract from metadata
        if (repository == null && mod.metadata) {
          const metadata = mod.metadata as any

          // NeoForge
          if (metadata.issueTrackerURL) {
            repository = extractGitHub(metadata.issueTrackerURL)
          }

          // Fabric
          if (repository == null && metadata.contact?.sources) {
            repository = extractGitHub(metadata.contact.sources)
          }
          if (repository == null && metadata.contact?.issues) {
            repository = extractGitHub(metadata.contact.issues)
          }
        }

        if (repository == null) {
          error.value = `Project does not have a link to its source or the source is not hosted on GitHub.`
        } else {
          repo.value = repository
          getGitHubBranches(repository.owner, repository.repo)
              .then(repoBranches => {
                const [mcVersion, loader] = props.version!.split('-')

                branches.value = repoBranches
                if (repoBranches.length == 0) {
                  error.value = `Linked repository is empty (https://github.com/${repository.owner}/${repository.repo}).`
                  return
                }
                // The simplest scenario: repo has only one branch
                if (repoBranches.length == 1) {
                  selectedSource.value = 'branch:' + repoBranches[0]!!
                  return
                }

                const attemptSelection = (branches: (string | null)[]) => {
                  for (let branch of branches) {
                    if (branch && repoBranches.includes(branch)) {
                      selectedSource.value = 'branch:' + branch
                      return
                    }
                  }
                }

                const selectBranchAutomatically = (minecraft: string) => {
                  attemptSelection([
                    // Repo has a branch named after the mc version
                    minecraft,

                    // Repo has a branch named loader/mcVersion
                    `${loader!.toLowerCase()}/${minecraft}`,
                    // Special case of the above for neo
                    loader?.toLowerCase() == 'neoforge' ? `neo/${minecraft}` : null,

                    // Repo has a branch named loader-mcVersion
                    `${loader!.toLowerCase()}-${minecraft}`,
                    // Special case of the above for neo
                    loader?.toLowerCase() == 'neoforge' ? `neo-${minecraft}` : null,
                  ])
                }

                // First attempt selecting a branch based on the exact Minecraft verison
                selectBranchAutomatically(mcVersion!)
                // or the Minecraft version with .x at the end
                if (!selectedSource.value) selectBranchAutomatically(mcVersion! + '.x')

                // Otherwise keep removing components until a match can be found (e.g. 1.21.1 -> 1.21.x, 1.21)
                const mcSplit = mcVersion!.split('.')
                while (mcSplit.length > 1 && !selectedSource.value) {
                  mcSplit.pop()
                  selectBranchAutomatically(mcSplit.join('.') + '.x')
                  if (!selectedSource.value) {
                    selectBranchAutomatically(mcSplit.join('.'))
                  }
                }
              })
              .catch(err => error.value = `Cannot load sources from GitHub: ${err}`)
        }

        loading.value = false
      })
})

function resetContent() {
  loading.value = true
  error.value = null
  fileContent.value = null
  fileLink.value = null
}

const onBranchSelected = (branch: string | null) => {
  if (!branch || !repo.value || !file.value) return
  resetContent()

  const repository = repo.value!!

  downloadGitHubBranch(repository.owner, repository.repo, branch)
      .then(result => {
        const zip = new JSZip()
        zip.loadAsync(result)
            .then(zip => {
              const fileName = file.value!!.file.name
              const zipFile = Object.values(zip.files)
                  .find(f => f.name.endsWith(fileName))

              if (!zipFile) {
                error.value = `Cannot find file named ${fileName} in branch ${branch}.`
                loading.value = false
              } else {
                zipFile.async('string').then(result => {
                  fileContent.value = result
                  fileLink.value = `https://github.com/${repository.owner}/${repository.repo}/blob/${branch}/${zipFile.name.substring(zipFile.name.indexOf('/') + 1)}`
                  loading.value = false
                })
              }
            })
      })
}

watch(selectedSource, newSource => {
  if (!newSource) return

  if (newSource === 'decompile') {
    openFromBinary()
  } else if (newSource.startsWith('branch:')) {
    onBranchSelected(newSource.substring('branch:'.length))
  }
})

const openFromBinary = () => {
  resetContent()

  downloadZip(`${getBaseUrl()}/api/internal/cdn-proxy?url=${binaryUrl.value!!}`) // CurseForge does not have CORS on their CDN... we might want to consider our own proxy
      .then(zip => {
        file.value!!.file.binaryExtractor!!(zip)
            .then(res => {
              const result = res as any
              loading.value = false
              if (result.error) {
                error.value = result.error
              } else {
                fileContent.value = result.content
              }
            })
      })
}

watch(showDialog, newValue => {
  if (!newValue) {
    file.value = undefined
    loading.value = false
    reset()
  }
})

const close = () => {
  showDialog.value = false
}
</script>

<style scoped>
.source-dialog-card {
  max-height: calc(100vh - 32px);
  border-radius: 16px;
  overflow: hidden;
}

.source-dialog-header {
  min-height: 72px;
  padding: 12px 12px 12px 16px;
}

.source-dialog-title {
  font-size: 1.05rem;
  font-weight: 750;
  white-space: normal;
  overflow-wrap: anywhere;
  padding-inline: 2px 8px;
}

.source-dialog-subtitle {
  padding-inline: 2px 8px;
  color: rgba(var(--v-theme-on-surface), 0.58);
}

.source-dialog-content {
  max-height: calc(100vh - 170px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px;
}

.source-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.source-select {
  max-width: 320px;
  flex: 1 1 320px;
}

.source-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.source-error {
  margin-bottom: 12px;
}

.loading-state {
  min-height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  color: rgba(var(--v-theme-on-surface), 0.72);
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  background: rgba(var(--v-theme-surface-variant), 0.12);
}

.loading-state div {
  display: grid;
  gap: 2px;
}

.loading-state span {
  font-size: 0.82rem;
  color: rgba(var(--v-theme-on-surface), 0.52);
}

.source-code {
  max-height: calc(100vh - 280px);
  overflow: auto;
}

.source-dialog-actions {
  padding: 8px 12px;
}

@media (max-width: 960px) {
  .source-dialog-card {
    max-height: calc(100vh - 24px);
    border-radius: 12px;
  }

  .source-dialog-content {
    max-height: calc(100vh - 132px);
    padding: 12px;
  }

  .source-toolbar {
    align-items: stretch;
  }
}

@media (max-width: 520px) {
  .source-dialog-header {
    min-height: 64px;
  }

  .source-toolbar {
    flex-wrap: wrap;
  }

  .source-select {
    max-width: none;
    flex-basis: 100%;
  }

  .source-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
