import { drawPage } from './page'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d
const c = document.getElementById('c') as HTMLCanvasElement
drawPage(c, async () => {}, innerWidth < innerHeight).then(p => { p.size(innerWidth, innerHeight, devicePixelRatio * n('ss', 1)); p.look(1, 0)
  const U = p.U, o = p.out; U.uFire.value = n('fire', 1); U.uLamp.value = n('lamp', .75) * n('fire', 1); U.uOn.value = n('fire', 1); U.uHead.value = n('head', .10); U.uSteam.value = n('steam', 1); U.uGloom.value = n('gloom', 1); U.uFog.value = 0; U.uMist.value = n('mist', .0012)
  o.uReach.value = n('reach', 4); o.uDim.value = n('dim', .25); U.uEmber.value = 0; if (o.uEmber) o.uEmber.value = 0
  o.uD.value *= n('line', innerWidth < innerHeight ? .66 : 1)
  p.frame(n('t', 12), 0); p.U; (window as any).P = p; (window as any).ready = true })
