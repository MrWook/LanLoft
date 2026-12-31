<template>
  <div class="nuxt-loading">
    <div class="loader">
      <div class="loaderOne"></div>
      <div class="loaderText">{{ text }}</div>
      <div class="loaderTwo"></div>
      <div class="loaderThree"></div>
    </div>
  </div>
</template>
<script lang="ts" setup>
interface Props {
  size?: string
  hasText?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: '200px',
  hasText: true,
})

const cssSize = computed(() => {
  return props.size
})
const text = computed(() => {
  return props.hasText ? 'LOADING...' : ''
})
</script>

<style scoped lang="scss">
body,
html,
.nuxt-loading {
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  margin: 0;
  padding: 0;
}

.loader {
  position: absolute;
  width: v-bind(cssSize);
  height: v-bind(cssSize);
  top: 50%;
  left: 50%;
  margin: -100px 0 0 -100px;
}

div {
  position: absolute;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  border-color: rgba(0, 112, 202, 1);
}

.loaderText {
  color: rgba(0, 156, 207, 1);
  text-align: center;
  padding-top: 43%;
}

.loaderOne {
  left: 0;
  top: 0;
  border-bottom: 3px solid;
  animation: rotateOne 1.15s linear infinite;
  box-shadow:
    0 10px 20px -5px rgba(0, 112, 202, 0.5),
    inset 0 -10px 20px -5px rgba(0, 112, 202, 0.5);
}

.loaderTwo {
  right: 0;
  top: 0;
  border-right: 3px solid;
  animation: rotateTwo 1.15s linear infinite;
  box-shadow:
    10px 0 20px -5px rgba(0, 112, 202, 0.5),
    inset -10px 0 20px -5px rgba(0, 112, 202, 0.5);
}

.loaderThree {
  right: 0;
  bottom: 0;
  border-top: 3px solid;
  animation: rotateTree 1.15s linear infinite;
  box-shadow:
    0 -10px 20px -5px rgba(0, 112, 202, 0.5),
    inset 0 10px 20px -5px rgba(0, 112, 202, 0.5);
}

@keyframes rotateOne {
  0% {
    transform: rotateX(35deg) rotateY(-45deg) rotateZ(0deg);
  }
  100% {
    transform: rotateX(35deg) rotateY(-45deg) rotateZ(360deg);
  }
}

@keyframes rotateTwo {
  0% {
    transform: rotateX(50deg) rotateY(10deg) rotateZ(0deg);
  }
  100% {
    transform: rotateX(50deg) rotateY(10deg) rotateZ(360deg);
  }
}

@keyframes rotateTree {
  0% {
    transform: rotateX(35deg) rotateY(55deg) rotateZ(0deg);
  }
  100% {
    transform: rotateX(35deg) rotateY(55deg) rotateZ(360deg);
  }
}
</style>
