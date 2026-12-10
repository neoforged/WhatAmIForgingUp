<template>
  <div class="queries-page">
    <header class="queries-header">
      <div>
        <h1>Queries</h1>
        <p class="queries-summary">Browse WAIFU queries.</p>
      </div>

      <v-text-field
          v-model="search"
          class="query-search"
          label="Search queries"
          prepend-inner-icon="mdi-magnify"
          clearable
          hide-details
          density="comfortable"
          variant="outlined"
          aria-label="Search queries"
      />
    </header>

    <template v-if="filteredGroups.length">
      <section v-for="group in filteredGroups" :key="group.path" class="query-group">
        <div class="group-heading">
          <v-avatar size="38" rounded="10" variant="tonal">
            <v-icon :icon="group.icon" size="20" />
          </v-avatar>
          <div>
            <h2>{{ group.group }}</h2>
            <p>{{ group.queries.length }} {{ group.queries.length === 1 ? 'query' : 'queries' }}</p>
          </div>
        </div>

        <div class="query-grid">
          <v-card
              v-for="query in group.queries"
              :key="query.path"
              class="query-card"
              :to="`/queries/${group.path}/${query.path}`"
              link
              elevation="0"
          >
            <v-card-item>
              <template v-slot:prepend>
                <v-avatar size="34" rounded="8" color="surface-variant" variant="tonal">
                  <v-icon icon="mdi-console-line" size="18" />
                </v-avatar>
              </template>
              <v-card-title>{{ query.name }}</v-card-title>
              <template v-slot:append>
                <v-icon icon="mdi-arrow-right" size="19" class="query-arrow" />
              </template>
            </v-card-item>
            <v-card-text class="query-description">
              <component :is="query.query.description" />
            </v-card-text>
          </v-card>
        </div>
      </section>
    </template>

    <v-card v-else elevation="0" class="empty-state">
      <v-avatar size="48" rounded="12" color="surface-variant" variant="tonal">
        <v-icon icon="mdi-magnify-remove-outline" size="24" />
      </v-avatar>
      <div>
        <h2>No matching queries</h2>
        <p>Try a different name or category.</p>
      </div>
      <v-btn variant="text" color="primary" @click="search = ''">Clear search</v-btn>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import {QUERIES} from "~/query/queries";

definePageMeta({
  title: 'Queries'
})

const search = ref('')

const filteredGroups = computed(() => {
  const term = search.value?.trim().toLowerCase()
  if (!term) return QUERIES

  return QUERIES
      .map(group => ({
        ...group,
        queries: group.queries.filter(query =>
            `${group.group} ${query.name}`.toLowerCase().includes(term)
        )
      }))
      .filter(group => group.queries.length > 0)
})
</script>

<style scoped>
.queries-page {
  max-width: 1180px;
  margin: 0 auto;
}

.queries-header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 32px;
  margin-bottom: 32px;
  padding: 4px 0 24px;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.queries-header h1 {
  margin: 0;
  font-size: clamp(2rem, 5vw, 3rem);
  line-height: 1;
  letter-spacing: -0.04em;
}

.queries-summary {
  margin: 10px 0 0;
  color: rgba(var(--v-theme-on-surface), 0.64);
}

.query-search {
  width: min(360px, 100%);
  flex: 0 0 360px;
}

.query-group {
  margin-bottom: 36px;
}

.group-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.group-heading h2 {
  margin: 0 0 2px;
  font-size: 1.05rem;
  font-weight: 750;
}

.group-heading p {
  margin: 0;
  color: rgba(var(--v-theme-on-surface), 0.52);
  font-size: 0.78rem;
}

.query-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.query-card {
  min-height: 142px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  transition: border-color 160ms ease, background-color 160ms ease, transform 160ms ease;
}

.query-card:hover,
.query-card:focus-visible {
  border-color: rgba(var(--v-theme-primary), 0.55);
  background: rgba(var(--v-theme-primary), 0.035);
  transform: translateY(-2px);
}

.query-card :deep(.v-card-item) {
  min-height: 64px;
  padding: 12px 12px 8px 14px;
}

.query-card :deep(.v-card-title) {
  padding: 0 8px;
  white-space: normal;
  font-size: 0.98rem;
  font-weight: 700;
  line-height: 1.25;
}

.query-description {
  min-height: 66px;
  padding-top: 4px;
  color: rgba(var(--v-theme-on-surface), 0.64);
  font-size: 0.88rem;
  line-height: 1.45;
}

.query-arrow {
  color: rgba(var(--v-theme-on-surface), 0.38);
  transition: color 160ms ease, transform 160ms ease;
}

.query-card:hover .query-arrow {
  color: rgb(var(--v-theme-primary));
  transform: translateX(3px);
}

.empty-state {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 16px;
  padding: 24px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}

.empty-state h2 {
  margin: 0 0 4px;
  font-size: 1rem;
}

.empty-state p {
  margin: 0;
  color: rgba(var(--v-theme-on-surface), 0.62);
}

@media (max-width: 960px) {
  .query-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .queries-header {
    align-items: stretch;
    flex-direction: column;
    gap: 20px;
  }

  .query-search {
    flex-basis: auto;
    width: 100%;
  }
}

@media (max-width: 520px) {
  .queries-header {
    margin-bottom: 24px;
  }

  .query-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .empty-state {
    grid-template-columns: auto 1fr;
  }

  .empty-state .v-btn {
    grid-column: 1 / -1;
  }
}
</style>
