<template>
  <div>
    <div v-if="prInformation" class="mb-4">
      <v-card
          :prepend-avatar="prInformation.pull_request.user.avatar_url"
          :title="`${prInformation.pull_request.title} #${prInformation.pull_request.number}`"
          :subtitle="`By ${prInformation.pull_request.user.login} | ${prInformation.repository.owner}/${prInformation.repository.repo} | ${prInformation.pull_request.head.sha}`"
      >
        <template v-slot:append>
          <v-btn icon="mdi-open-in-new" target="_blank" :href="prInformation.pull_request._links.html.href"/>
        </template>
      </v-card>
    </div>

    <version-selection v-model="version" />

    <div v-if="version">
      <v-file-input
          v-model="jccFile"
          label="Upload JCC Report"
          accept="application/json"
          prepend-icon="mdi-file-chart"
          @change="() => onJccFileChanged()"
          v-if="!reportFromQueryParam"
      />

      <v-expansion-panels v-model="activeQuery" class="query-panels" variant="accordion">
        <immutable-query
            v-for="(query, index) in queries"
            :key="query.title"
            :title="query.title"
            :value="index"
            :type="query.type"
            :parameters="query.parameters as any"
            :refresh="activeQuery === index ? refresh : null"
        />
      </v-expansion-panels>
    </div>
    <v-alert
        v-else
        type="info"
        variant="tonal"
        title="Missing parameter"
        text="Please select a version to view the report."
    />

    <mod-information-dialog :version="version" v-model:modId="selectedMod" />
    <file-source-dialog :version="version" v-model:selected-file="selectedFile" />
  </div>
</template>

<script setup lang="ts">
import type {JCCReport, WaifuInformation} from "~/utils/jcc";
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

interface Query<P extends QueryParameterSet, D> {
  title: string
  type: QueryType<P, D>
  parameters: ExtractQueryParametersWithVersion<P>
}

const queries = shallowRef<Query<any, any>[]>([])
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

async function process(input: string) {
  queries.value = []
  activeQuery.value = null
  await nextTick()

  const neededQueries: Query<any, any>[] = []

  const report = JSON.parse(input) as JCCReport
  Object.values(report.reports).forEach(rep => Object.entries(rep).forEach(([clazz, report]) => {
    if (report.classIncompatibilities.find(wasRemoved)) {
      neededQueries.push(q(qs.IMPLEMENTATIONS_QUERY, {
        title: `Implementations of removed class ${clazz}`,
        parameters: {
          version: version,
          class: ref(clazz)
        }
      }))

      // Removing a class should trigger warnings for references to its methods
      neededQueries.push(q(qs.METHOD_REFERENCES_QUERY, {
        title: `References to methods of removed class ${clazz}`,
        parameters: {
          version: version,
          class: ref(clazz),
          method: ref('/.*/'),
          filter: ref(undefined),
          indirectReferences: ref(true)
        }
      }))
    }
    Object.entries(report.methodIncompatibilities).forEach(method => {
      if (method[1].find(wasRemoved)) {
        neededQueries.push(q(qs.METHOD_REFERENCES_QUERY, {
          title: `References to removed method ${clazz.split("/").pop()}.${method[0]}`,
          parameters: {
            version: version,
            class: ref(clazz),
            method: ref(method[0]),
            filter: ref(undefined),
            indirectReferences: ref(true)
          }
        }))
      }
    })
  }))

  prInformation.value = report._waifu_info
  queries.value = neededQueries
  refresh.value++
}

const reportFromQueryParam = route.query['report'] as string | null
if (reportFromQueryParam) {
  fetch(decodeURIComponent(reportFromQueryParam)).then(async result => await process(await result.text()))
}

function onJccFileChanged() {
  const reader = new FileReader();
  reader.onload = async e => await process(e.target!.result! as string)

  reader.readAsText(new Blob([jccFile.value!], {type: "application/json"}));
}
</script>

<style scoped>
.query-panels {
  gap: 10px;
}
</style>
