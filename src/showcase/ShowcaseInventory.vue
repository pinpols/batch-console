<template>
  <section class="showcase-section" id="inventory" data-testid="showcase-inventory">
    <h2>AT01–AT06 控件盘点</h2>
    <p class="showcase-hint">
      复用真实控件与公共 Token，不引入第二套业务组件；桌面与手机差异按现有实现保留。
    </p>
    <div class="showcase-table-wrap">
      <table class="showcase-table" data-testid="showcase-inventory-table">
        <thead>
          <tr>
            <th>编号</th>
            <th>控件</th>
            <th>实现路径</th>
            <th>关键 Token</th>
            <th>调用方 / 证据</th>
            <th>桌面 / 手机差异</th>
            <th>保留项</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in inventory" :key="row.id">
            <td>
              <strong>{{ row.id }}</strong>
            </td>
            <td>{{ row.control }}</td>
            <td class="showcase-code">{{ row.paths }}</td>
            <td class="showcase-code">{{ row.tokens }}</td>
            <td>{{ row.callers }}</td>
            <td>{{ row.desktopMobile }}</td>
            <td>{{ row.retained }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <h3>状态矩阵</h3>
    <div class="showcase-table-wrap" data-testid="showcase-state-matrix">
      <table class="showcase-table">
        <thead>
          <tr>
            <th>控件</th>
            <th>默认</th>
            <th>悬停 / 聚焦</th>
            <th>禁用</th>
            <th>加载</th>
            <th>空态 / 异常</th>
            <th>长文案</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in stateMatrix" :key="row.control">
            <td>
              <strong>{{ row.control }}</strong>
            </td>
            <td>{{ row.default }}</td>
            <td>{{ row.hoverFocus }}</td>
            <td>{{ row.disabled }}</td>
            <td>{{ row.loading }}</td>
            <td>{{ row.emptyError }}</td>
            <td>{{ row.longText }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { SHOWCASE_INVENTORY, SHOWCASE_STATE_MATRIX } from './showcaseData'

  const inventory = SHOWCASE_INVENTORY
  const stateMatrix = SHOWCASE_STATE_MATRIX
</script>
