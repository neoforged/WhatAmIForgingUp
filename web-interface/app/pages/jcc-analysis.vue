<template>
  <div>
    <v-card v-if="prInformation" class="source-card mb-5" variant="tonal">
      <v-card-item
          :prepend-avatar="prInformation.pull_request.user.avatar_url"
          :title="`${prInformation.pull_request.title} #${prInformation.pull_request.number}`"
          :subtitle="`By ${prInformation.pull_request.user.login} · ${prInformation.repository.owner}/${prInformation.repository.repo}`"
      >
        <template v-slot:append>
          <v-btn
              icon="mdi-open-in-new"
              variant="text"
              target="_blank"
              :href="prInformation.pull_request._links.html.href"
              aria-label="Open pull request"
          />
        </template>
      </v-card-item>
      <v-card-text class="source-commit">
        <v-icon icon="mdi-source-commit" size="small" />
        <code>{{ prInformation.pull_request.head.sha }}</code>
      </v-card-text>
    </v-card>

    <v-card class="setup-card mb-5" variant="outlined">
      <v-card-text>
        <div class="setup-content ma-1">
          <div class="setup-copy">
            <div class="section-title">Choose a target version</div>
            <p>Select the Minecaft version to search for references to removed classes, methods and fields.</p>
          </div>
          <version-selection v-model="version" density="compact" />
        </div>
        <v-file-input
            v-if="!reportFromQueryParam"
            v-model="jccFile"
            class="report-input"
            label="Upload JCC report"
            accept="application/json,.json"
            prepend-icon="mdi-file-upload-outline"
            hide-details
            clearable
            @update:model-value="onJccFileChanged"
        />
      </v-card-text>
    </v-card>

    <v-alert
        v-if="errorMessage"
        class="mb-5"
        type="error"
        variant="tonal"
        closable
        title="Unable to load report"
        :text="errorMessage"
        @click:close="errorMessage = ''"
    />

    <v-alert
        v-if="loading"
        class="mb-5"
        type="info"
        variant="tonal"
        title="Loading report"
    >
      <template v-slot:prepend>
        <v-progress-circular indeterminate color="info" size="20" width="2" />
      </template>
    </v-alert>

    <v-alert
        v-if="!version"
        type="info"
        variant="tonal"
        title="Select a version"
        text="Please select a version to view the report."
    />

    <template v-else-if="hasReport">
      <div v-if="groups.length" class="results-toolbar">
        <div class="result-summary">
          <div class="section-title">Affected classes</div>
          <span>{{ filteredGroups.length }} of {{ groups.length }} classes</span>
        </div>
        <v-text-field
            v-model="classSearch"
            class="class-search"
            label="Filter classes"
            placeholder="Search by class name"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="comfortable"
            clearable
            hide-details
        />
      </div>

      <v-alert
          v-if="!groups.length && !loading"
          type="warning"
          variant="tonal"
          title="No removed classes or methods found"
          text="This report is empty."
      />
      <v-alert
          v-else-if="groups.length && !filteredGroups.length"
          type="info"
          variant="tonal"
          title="No matching classes"
          text="Try a different class name or clear the search."
      />

      <v-expansion-panels
          v-if="filteredGroups.length"
          v-model="activeClass"
          class="class-panels"
          variant="accordion"
      >
        <v-expansion-panel
            v-for="group in filteredGroups"
            :key="group.clazz"
            :value="group.clazz"
            class="class-panel"
        >
          <v-expansion-panel-title class="class-panel-title">
            <div class="class-heading">
              <v-icon icon="mdi-language-java" color="primary" />
              <code class="class-name">{{ group.clazz }}</code>
              <v-chip size="small" variant="tonal">
                {{ group.queries.length }} {{ group.queries.length === 1 ? 'query' : 'queries' }}
              </v-chip>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <p class="class-description">
              References to this class and its removed members in <strong>{{ version }}</strong>.
            </p>
            <v-expansion-panels
                v-model="activeQuery"
                class="query-panels"
                variant="accordion"
            >
              <immutable-query
                  v-for="query in group.queries"
                  :key="query.id"
                  :title="query.title"
                  :value="query.id"
                  :type="query.type"
                  :parameters="query.parameters as any"
                  :refresh="activeQuery === query.id ? refresh : null"
              />
            </v-expansion-panels>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </template>

    <mod-information-dialog :version="version" v-model:modId="selectedMod" />
    <file-source-dialog :version="version" v-model:selected-file="selectedFile" />
  </div>
</template>

<script setup lang="ts">
import type {ClassReport, JCCReport, WaifuInformation} from "~/utils/jcc";
import type {ExtractQueryParametersWithVersion, QueryParameterSet, QueryType} from "~/query/query-builder";
import * as qs from "~/query/queries"
import ImmutableQuery from "~/components/immutable-query.vue";
import {useFileSelection, useModSelection} from "~/utils/globals";
import ModInformationDialog from "~/components/mod-information-dialog.vue";
import VersionSelection from "~/components/form/version-selection.vue";
import {useRoute} from "vue-router";

useSeoMeta({
  title: 'JCC Report Analysis'
})

definePageMeta({
  title: 'JCC Report Analysis',
})

const selectedMod = useModSelection()
const selectedFile = useFileSelection()
const route = useRoute()

const jccFile = ref<File>()

const prInformation = ref<WaifuInformation>()
const loading = ref(false)
const errorMessage = ref('')
const hasReport = ref(false)
const classSearch = ref('')

interface Query<P extends QueryParameterSet, D> {
  id: number
  title: string
  type: QueryType<P, D>
  parameters: ExtractQueryParametersWithVersion<P>
}

interface QueryGroup {
  clazz: string
  queries: Query<any, any>[]
}

const groups = shallowRef<QueryGroup[]>([])
const filteredGroups = computed(() => {
  const search = classSearch.value.trim().toLocaleLowerCase()
  if (!search) return groups.value
  return groups.value.filter(group => group.clazz.toLocaleLowerCase().includes(search))
})
const activeClass = ref<string | null>(null)
const activeQuery = ref<number | null>(null)

const refresh = ref(0)

const version = ref<string>() as Ref<string>
watch(version, (ov, nv) => {
  if (ov != nv) refresh.value++
})

function q<P extends QueryParameterSet, D>(type: QueryType<P, D>, additional: Omit<Query<P, D>, 'type'>): Query<P, D> {
  return {
    type: type,
    ...additional
  }
}

function process(input: string) {
  let qIds = 0

  const report = JSON.parse(input) as JCCReport
  if (!report || !report.reports || typeof report.reports !== 'object') {
    throw new Error('The selected file is not a valid JCC report.')
  }

  const groupedQueries = new Map<string, Query<any, any>[]>()
  const addQuery = (clazz: string, query: Query<any, any>) => {
    let queriesForClass = groupedQueries.get(clazz)
    if (!queriesForClass) {
      queriesForClass = []
      groupedQueries.set(clazz, queriesForClass)
    }
    queriesForClass.push(query)
  }

  Object.values(report.reports).forEach(projectReport => {
    Object.entries(projectReport).forEach(([clazz, classReport]: [string, ClassReport]) => {
      if (classReport.classIncompatibilities.find(wasRemoved)) {
        addQuery(clazz, q(qs.IMPLEMENTATIONS_QUERY, {
          id: qIds++,
          title: 'Find implementations of this removed class',
          parameters: {
            version: version,
            class: ref(clazz)
          }
        }))
      }

      Object.entries(classReport.methodIncompatibilities).forEach(([method, issues]) => {
        if (issues.find(wasRemoved)) {
          addQuery(clazz, q(qs.METHOD_REFERENCES_QUERY, {
            id: qIds++,
            title: `Find references to removed method ${clazz.split("/").pop()}.${method}`,
            parameters: {
              version: version,
              class: ref(clazz),
              method: ref(method),
              filter: ref(undefined),
              indirectReferences: ref(true)
            }
          }))
        }
      })
    })
  })

  groups.value = Array.from(groupedQueries, ([clazz, queries]) => ({
    clazz,
    queries
  })).sort((a, b) => a.clazz.localeCompare(b.clazz))
  activeClass.value = null
  activeQuery.value = null
  prInformation.value = report._waifu_info
  hasReport.value = true
  refresh.value++
}

const reportFromQueryParam = route.query.report as string | null
if (reportFromQueryParam) {
  loadReportFromUrl(reportFromQueryParam)
}

async function loadReportFromUrl(url: string) {
  loading.value = true
  errorMessage.value = ''
  const result = await fetch(decodeURIComponent(url))
  if (result.ok) {
    process(await result.text())
  } else {
    errorMessage.value = `Failed to load report from ${url}`
  }
  loading.value = false
}

async function onJccFileChanged(file?: File | File[] | null) {
  const selectedFile = Array.isArray(file) ? file[0] : file
  if (!selectedFile) return

  loading.value = true
  errorMessage.value = ''
  hasReport.value = false
  groups.value = []
  prInformation.value = undefined

  try {
    process(await selectedFile.text())
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  loading.value = false
}
</script>

<style scoped>
.setup-copy p {
  margin-top: 7px;
  color: rgba(var(--v-theme-on-surface), 0.65);
}

.source-card,
.setup-card {
  border-radius: 6px;
}

.source-commit {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 0;
  opacity: 0.75;
}

.source-commit code {
  overflow-wrap: anywhere;
}

.setup-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 320px);
  align-items: end;
  gap: 20px;
}

.section-title {
  font-size: 1rem;
  font-weight: 650;
}

.setup-copy p {
  margin-bottom: 0;
  font-size: 0.9rem;
}

.report-input {
  max-width: 520px;
  margin-top: 20px;
}

.results-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin: 28px 0 14px;
}

.result-summary > span {
  display: block;
  margin-top: 3px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 0.85rem;
}

.class-search {
  max-width: 360px;
}

.class-panels {
  gap: 10px;
}

.class-panel {
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 6px !important;
  transition: border-color 160ms ease;
}

.class-panel.v-expansion-panel--active {
  border-color: rgba(var(--v-theme-primary), 0.45);
}

.class-panel-title {
  min-height: 64px;
}

.class-heading {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}

.class-name {
  min-width: 0;
  font-size: 0.92rem;
  overflow-wrap: anywhere;
}

.class-description {
  margin-bottom: 14px;
  color: rgba(var(--v-theme-on-surface), 0.65);
  font-size: 0.9rem;
}

.query-panels {
  gap: 8px;
}

@media (max-width: 640px) {
  .page-heading {
    align-items: center;
  }

  .setup-content {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .results-toolbar {
    align-items: stretch;
    flex-direction: column;
    gap: 12px;
  }

  .class-search {
    max-width: none;
  }

  .class-heading {
    gap: 8px;
  }
}
</style>
