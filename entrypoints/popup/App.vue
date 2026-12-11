<script setup lang="ts">
import { browser } from 'wxt/browser'

function openChatGPT() {
  browser.tabs.create({ url: 'https://chatgpt.com' })
}
</script>

<template>
  <div class="popup-container">
    <div class="header">
      <span class="logo">🌲</span>
      <h2>AI Task Path Graph</h2>
    </div>
    <p class="desc">
      Break down complex tasks into interactive flowcharts with dependencies and branching decisions in ChatGPT.
    </p>
    <div class="steps">
      <div class="step-item">
        1. Open ChatGPT
      </div>
      <div class="step-item">
        2. Enable <b>"Task Path Graph Mode"</b> above the input box
      </div>
      <div class="step-item">
        3. Enter your goal and send the message to generate an interactive graph
      </div>
    </div>
    <button class="cta-btn" @click="openChatGPT">
      Open ChatGPT to Get Started ↗
    </button>
  </div>
</template>

<style scoped>
.popup-container {
  width: 280px;
  padding: 16px;
  font-family: system-ui, -apple-system, sans-serif;
  color: #1e293b;
  background: #ffffff;
}
.header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.logo {
  font-size: 20px;
}
h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}
.desc {
  font-size: 12px;
  color: #64748b;
  line-height: 1.4;
  margin: 0 0 12px 0;
}
.steps {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.step-item {
  font-size: 12px;
  color: #334155;
}
.cta-btn {
  width: 100%;
  padding: 8px 12px;
  background: #2563eb;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.cta-btn:hover {
  background: #1d4ed8;
}
</style>
