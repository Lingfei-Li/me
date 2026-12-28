const find = selector => document.querySelector(selector)

const dialog = find('dialog')
const menu = find('#menu')
const experiment = find('#experiment')
const slider = find('input')
const dots = document.querySelectorAll('.lane i')
let latency

function showPanel(title, navigation = false) {
  find('#title').textContent = title
  menu.hidden = !navigation
  experiment.hidden = navigation
  if (!dialog.open) dialog.showModal()
  else find('#close').focus()
}

find('#close').onclick = () => dialog.close()
dialog.onclick = event => {
  if (event.target === dialog) {
    const box = dialog.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close()
  }
}

menu.onclick = event => {
  if (event.target.closest('a')) dialog.close()
}
document.onkeydown = event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (dialog.open) dialog.close()
    else showPanel('Jump to', true)
  }
}

slider.oninput = () => { find('output').value = slider.value + ' ms' }
for (const button of document.querySelectorAll('#lab button')) {
  button.onclick = () => {
    latency = button.dataset.test === 'delay'
    find('#experiment p').textContent = latency
      ? 'Compare immediate feedback on top with a delayed response below.'
      : 'Compare linear motion on top with an ease-out curve below.'
    find('label span').textContent = latency ? 'Delay' : 'Duration'
    slider.value = latency ? 300 : 900
    slider.oninput()
    showPanel(button.firstChild.textContent)
  }
}

function resetDots() {
  for (const dot of dots) {
    for (const animation of dot.getAnimations()) animation.cancel()
  }
}
dialog.onclose = resetDots
find('#run').onclick = () => {
  resetDots()
  dots.forEach((dot, index) => {
    const distance = dot.parentElement.clientWidth - dot.clientWidth
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const frames = reduce ? [{ opacity: .2 }, { opacity: 1 }]
      : [{ transform: 'translateX(0)' }, { transform: 'translateX(' + distance + 'px)' }]
    dot.animate(frames, {
      duration: latency ? 180 : Number(slider.value),
      delay: latency && index ? Number(slider.value) : 0,
      easing: index && !latency ? 'ease-out' : 'linear',
      fill: 'forwards'
    })
  })
}

// Orthographic projection. The blocks describe a stage, not a project count.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const workList = find('#work-list')
const reset = find('#reset-work')

function illustration(button) {
  const canvas = button.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  canvas.hidden = false
  const single = button.dataset.view === 'build'
  const styles = getComputedStyle(canvas)
  const ink = styles.getPropertyValue('--color-ink')
  const [top, shadow, grid] = ['top','right','grid'].map(
    name => styles.getPropertyValue('--cube-' + name)
  )
  // Fixed light from above, left and slightly in front of the viewer.
  function shade(normalX, normalDepth) {
    const light = Math.max(0, -.54 * normalX + .43 * normalDepth)
    return `color-mix(in srgb, ${top} ${light * 100}%, ${shadow})`
  }
  const blocks = []
  for (let z = 0; z < 4; z++)
    for (let x = -2; x <= 2; x++)
      for (let y = -2; y <= 2; y++) blocks.push([x,y,z])

  function draw(progress, yaw, tilt, lens) {
    ctx.clearRect(0,0,300,300)
    // Stay in the same octant so the same three faces remain visible.
    const angle = Math.PI / 4 - yaw * .66 * (1 - Math.abs(lens)) + lens * .52
    const elevation = Math.PI / 6 + tilt * .31
    const vertical = Math.cos(elevation), recede = Math.sin(elevation)
    const center = single ? 1.85 : (3 * (1 + progress*.14) + .89) / 2
    const c = Math.cos(angle), s = Math.sin(angle)
    const left = shade(-s, c)
    const right = shade(c, s)
    const unit = 34
    const depth = (x,y) => x*s + y*c
    function path(points, fill, stroke, width) {
      ctx.beginPath()
      for (const [x,y,z] of points) {
        ctx.lineTo(150 + unit*(x*c-y*s), 150 + unit*(recede*depth(x,y) - vertical*(z-center)))
      }
      if (fill) {
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()
      }
      ctx.lineWidth = width
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
    function cube(x,y,z,size) {
      const h = size/2
      const base = [[x-h,y-h,z],[x+h,y-h,z],[x+h,y+h,z],[x-h,y+h,z]]
      const lid = base.map(([u,v]) => [u,v,z+size])
      const edge = single ? 2.2 : 1.45
      path([base[1],base[2],lid[2],lid[1]],right,ink,edge)
      path([base[2],base[3],lid[3],lid[2]],left,ink,edge)
      path(lid,top,ink,edge)
    }
    ctx.setLineDash([4,4])
    for(let k=-2.5;k<=2.5;k++){
      path([[k,-2.5,0],[k,2.5,0]],null,grid,1.25)
      path([[-2.5,k,0],[2.5,k,0]],null,grid,1.25)
    }
    ctx.setLineDash([])
    if(single){
      const z = .65 + progress*.65
      for(const x of [-1,1]) for(const y of [-1,1])
        path([[x,y,0],[x,y,z]],null,grid,1)
      cube(0,0,z,2)
    } else {
      const pitch = 1 + progress*.14
      // Back-to-front within each layer, bottom layer first.
      blocks.sort(([x,y,z],[u,v,w]) => z-w || depth(x-u,y-v))
      for(const [x,y,z] of blocks) cube(x*pitch,y*pitch,z*pitch,.89)
    }
  }

  const current = [0, 0, 0, 0]
  const target = [0, 0, 0, 0]
  let restingAngle = 0
  let frame = null, lastTime = 0, hover = false
  function step(now) {
    const blend = reduced.matches ? 1 : 1 - Math.exp(-Math.max(1, now - lastTime) / 75)
    lastTime = now
    frame = null
    for (let i = 0; i < current.length; i++) {
      const delta = target[i] - current[i]
      current[i] = Math.abs(delta) < .001 ? target[i] : current[i] + delta * blend
    }
    draw(...current)
    if (current.some((v,i) => v !== target[i])) frame = requestAnimationFrame(step)
  }
  function update(lens) {
    if (lens !== undefined) restingAngle = lens
    target[3] = hover ? 0 : restingAngle
    target[0] = button.getAttribute('aria-pressed') === 'true' ? 1 : hover ? .52 : 0
    if (frame === null) {
      lastTime = performance.now()
      frame = requestAnimationFrame(step)
    }
  }
  function track(event) {
    if (event.pointerType === 'touch' || reduced.matches) return
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    hover = true
    target[1] = Math.tanh(2.6 * ((event.clientX - rect.left) / rect.width - .5))
    target[2] = Math.tanh(2.6 * ((event.clientY - rect.top) / rect.height - .5))
    update()
  }
  function settle() {
    hover = false
    target[1] = target[2] = 0
    update()
  }
  button.onpointerenter = button.onpointermove = track
  button.onpointerleave = button.onpointercancel = settle
  reduced.addEventListener('change', settle)
  draw(...current)
  return update
}

const stages = [...document.querySelectorAll('.stage')]
const refresh = stages.map(illustration)
function filterWork(selected) {
  for (const group of workList.children) {
    const phases = [...group.querySelectorAll('.phase')]
    for (const phase of phases) phase.hidden = !!selected && phase.dataset.stage !== selected
    group.hidden = phases.every(phase => phase.hidden)
  }
  for (const note of workList.querySelectorAll('[data-stage-note]')) {
    const overview = note.parentElement.querySelector('[data-stage-note="all"]')
    note.hidden = note.dataset.stageNote !== (selected || (overview ? 'all' : 'build'))
  }
  workList.classList.toggle('focused', !!selected)
  reset.hidden = !selected
  stages.forEach((button,i) => {
    button.setAttribute('aria-pressed',button.dataset.view === selected)
    refresh[i]()
  })
}
for (const button of stages) {
  button.disabled = false
  button.onclick = () => filterWork(button.getAttribute('aria-pressed') === 'true' ? null : button.dataset.view)
}
reset.onclick = () => {
  find('.stage[aria-pressed=true]').focus({preventScroll:true})
  filterWork(null)
}

// Keep the summary visible and let the stage filter choose which lists to reveal.
const narrowWork = matchMedia('(max-width: 900px)')
for (const [index, group] of [...workList.children].entries()) {
  const heading = group.querySelector('h3')
  const label = heading.textContent
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.textContent = label
  const phases = [...group.querySelectorAll('.phase')]
  toggle.setAttribute('aria-controls', phases.map(phase =>
    phase.id = `work-${index}-${phase.dataset.stage}`
  ).join(' '))
  function expand(open) {
    toggle.setAttribute('aria-expanded', open)
    group.classList.toggle('collapsed', !open)
  }
  toggle.onclick = () => expand(group.classList.contains('collapsed'))
  function layout() {
    heading.replaceChildren(narrowWork.matches ? toggle : label)
    expand(!narrowWork.matches || !!group.querySelector('details[open], :target'))
  }
  function revealProject() {
    const project = group.querySelector('details:target')
    if (!project) return
    if (project.closest('.phase').hidden) filterWork(null)
    expand(true)
    project.open = true
    project.scrollIntoView()
  }
  narrowWork.addEventListener('change', layout)
  window.addEventListener('hashchange', revealProject)
  layout()
  // The browser may resolve the initial fragment after deferred scripts run.
  if (location.hash) window.addEventListener('load', revealProject, { once: true })
}

// Preview the geometry without switching the text until activation.
const lenses = document.querySelectorAll('#work [data-lens]')
let pinnedLens
function previewLens(lens = pinnedLens) {
  const direction = lens === 'product' ? -1 : lens === 'engineering' ? 1 : 0
  for (const update of refresh) update(direction)
}
// Work and leadership have independent summaries. Project details stay intact.
for (const group of document.querySelectorAll('.lenses')) {
  const buttons = group.querySelectorAll('[data-lens]')
  const summaries = group.closest('section').querySelectorAll('.byline [data-angle], #principles > [data-angle]')
  function selectLens(lens) {
    for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.lens === lens)
    for (const copy of summaries) copy.hidden = copy.dataset.angle !== lens
  }
  for (const button of buttons) button.addEventListener('click', () => selectLens(button.dataset.lens))
  selectLens('product')
  group.hidden = false
}
for (const button of lenses) {
  const lens = button.dataset.lens
  button.onpointerenter = event => {
    if (event.pointerType !== 'touch') previewLens(lens)
  }
  button.onpointerleave = button.onpointercancel = () => previewLens()
  button.onfocus = () => {
    if (button.matches(':focus-visible')) previewLens(lens)
  }
  button.onblur = () => {
    if (!document.querySelector('#work [data-lens]:hover')) previewLens()
  }
  button.onclick = () => {
    pinnedLens = lens
    previewLens()
  }
}
