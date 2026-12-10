<template>
  <div v-if="code" class="code-block" :class="{ 'code-block--compact': compact }">
    <pre><code ref="codeRef" :class="`language-${language}`">{{ code }}</code></pre>
  </div>
</template>

<script lang="ts">
import {nextTick, onMounted, ref, watch} from 'vue';
import hljs from 'highlight.js'

import 'highlight.js/styles/github-dark.css'

import java from 'highlight.js/lib/languages/java'
hljs.registerLanguage('java', java);
import json from 'highlight.js/lib/languages/json'
hljs.registerLanguage('json', json);

export default {
  name: 'CodeBlock',
  props: {
    code: {
      type: String,
      required: true
    },
    language: {
      type: String
    },
    highlightLines: {
      type: Array,
      required: false
    },
    compact: {
      type: Boolean,
      default: false
    }
  },
  setup(props) {
    const codeRef = ref<HTMLElement | null>(null);

    const getTextPosition = (root: Node, position: number) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let remaining = position;
      let node = walker.nextNode();

      while (node) {
        if (remaining <= (node.textContent?.length ?? 0)) {
          return {node, offset: remaining};
        }
        remaining -= node.textContent?.length ?? 0;
        node = walker.nextNode();
      }

      return null;
    };

    const highlight = async () => {
      await nextTick();
      const codeElement = codeRef.value;
      if (!codeElement) return;

      codeElement.removeAttribute('data-highlighted');
      if (props.language) hljs.highlightElement(codeElement);

      const highlightLines = new Set(props.highlightLines as number[] ?? [])
      if (highlightLines.size == 0) return

      const codeText = codeElement.textContent;
      const lines = codeText.split(/\r\n|\r|\n/);

      let first = false;

      for (let line of [...highlightLines].sort()) {
        const lineText = lines[line];
        if (!lineText) return;

        const lineBreak = /\r\n|\r|\n/g;
        let lineStart = 0;
        for (let currentLine = 0; currentLine < line; currentLine++) {
          const match = lineBreak.exec(codeText);
          if (!match) return;
          lineStart = lineBreak.lastIndex;
        }

        const start = getTextPosition(codeElement, lineStart);
        const end = getTextPosition(codeElement, lineStart + lineText.length);
        if (!start || !end) return;

        const range = document.createRange();
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
        const highlightElement = document.createElement('span');
        highlightElement.className = 'selected-line';
        highlightElement.appendChild(range.extractContents());
        range.insertNode(highlightElement);

        if (!first) {
          highlightElement.scrollIntoView({block: 'center'});
          first = true;
        }
      }
    };

    onMounted(highlight);
    watch(() => [props.code, props.language, props.highlightLines], highlight);

    return {codeRef};
  }
};
</script>

<style scoped>
.code-block {
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.16);
  scrollbar-width: none;
  overflow-x: auto;

  :deep(.selected-line) {
    box-sizing: border-box;
    margin-inline: -12px;
    padding-inline: 12px;
    background: rgba(var(--v-theme-primary), 0.16);
    box-shadow: inset 3px 0 rgb(var(--v-theme-primary));
  }
}

.code-block--compact {
  border: 1px solid rgb(112 137 81 / 0.18);
  border-radius: 6px;
  background: rgb(81 96 65 / 0.05);
  box-shadow: inset 3px 0 0 rgb(80 95 62 / 0.34);
}

pre {
  margin: 0;
  padding: 0;
  overflow-x: auto;
  white-space: pre;
}

code {
  display: block;
  min-width: 100%;
  white-space: pre;
  font-family: 'Fira Code', monospace;
  font-size: 0.9rem;
  line-height: 1.55;
  padding: 12px;
}

.code-block--compact code {
  padding: 6px 8px;
  font-size: 0.78rem;
  line-height: 1.4;
}
</style>
