<template>
  <v-expansion-panel
      :value="props.value"
      @group:selected="onSelected"
  >
    <v-expansion-panel-title class="query-panel-title">
      <span class="query-panel-title-text">{{ props.title }}</span>
    </v-expansion-panel-title>
    <v-expansion-panel-text>
      <component :is="component"/>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>

<script setup lang="ts">
import {type QueryType} from '~/query/query-builder'

const props = defineProps<{
  title: string,
  value: number,
  type: QueryType<any, any>,
  parameters: any,
  refresh: any | null
}>()

const queryClient = useQueryClient()

function onSelected(selected: {value: boolean}) {
  if (selected.value) {
    load()
  }
}

const parameters: Record<string, Ref> = {}
Object.entries(props.parameters).forEach(([k, v]) => {
  parameters[k] = isRef(v) ? v : ref(v)
})

const data = ref<any>(undefined)

const component = props.type.renderer(queryClient, parameters as any, data)
let requestId = 0

watch(() => props.refresh, (refreshKey, previousRefreshKey) => {
  if (refreshKey === previousRefreshKey || refreshKey === null) return
  data.value = undefined
  requestId++
  load()
})

async function load() {
  if (data.value !== undefined) return

  data.value = undefined
  const request = ++requestId
  const result = await props.type.queryData(queryClient, parameters as any)
  if (request === requestId) {
    data.value = result
  }
}
</script>

<style scoped>
.query-panel-title {
  padding-block: 14px;
  font-size: 1rem;
  font-weight: 550;
  line-height: 1.4;
}

.query-panel-title-text {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
