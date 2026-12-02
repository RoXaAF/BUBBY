const duration = 2800;
const speed = 125;

export async function revealThroughTrees(showMeadow) {
  const curtain = document.getElementById('arrival-trees');
  const trees = [...curtain.querySelectorAll('.arrival-tree')];
  const offscreen = ['translateX(-110%)','translateX(110%)'];
  const closed = 'translateX(0)';
  let sweep = [];

  function move(closing) {
    sweep.forEach(animation=>animation.cancel());
    sweep = trees.map((tree,index)=>tree.animate(
      closing ? [{transform:offscreen[index]},{transform:closed}] : [{transform:closed},{transform:offscreen[index]}],
      {duration:closing?480:940,easing:closing?'ease-in':'cubic-bezier(.48,0,.76,.93)',fill:'both'}
    ));
    return Promise.all(sweep.map(animation=>animation.finished));
  }

  curtain.hidden = false;
  let arrival;
  try {
    await move(true);
    arrival = showMeadow();
    await move(false);
  } finally {
    curtain.hidden = true;
    sweep.forEach(animation=>animation.cancel());
  }
  await arrival;
}

export function setupHouseArrival(stage) {
  const world = stage.closest('.meadow-world');
  const cottage = stage.querySelector('.cottage');
  const door = stage.querySelector('.cottage-door');
  const house = cottage.querySelector('.cottage-art');
  const walker = stage.querySelector('.arrival-walker');
  const atlas = walker.querySelector('img');
  const road = stage.querySelector('.cottage-approach');
  const trail = road.querySelector('.approach-road');
  const skip = world.parentElement.querySelector('.arrival-skip');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let stageWidth, stageHeight, entry;

  function drawPath() {
    stageWidth = stage.clientWidth;
    stageHeight = stage.clientHeight;
    if (!stageWidth || !stageHeight) return;
    const x = cottage.offsetLeft + door.offsetLeft + door.offsetWidth * .5;
    const y = cottage.offsetTop + door.offsetTop + door.offsetHeight;
    entry = {x,y};
    const startY = Math.min(stageHeight - 6, Math.max(y + 50, stageHeight * .93));
    const path = `M-50 ${startY} C${x * .28} ${startY - 47}, ${x * .74} ${startY + 58}, ${x} ${y - 2}`;
    road.setAttribute('viewBox', `0 0 ${stageWidth} ${stageHeight}`);
    road.style.setProperty('--road-width', Math.max(28,Math.min(67,stageWidth*.055)));
    for (const line of road.querySelectorAll('path')) line.setAttribute('d',path);
  }

  const observer = new ResizeObserver(drawPath);
  observer.observe(stage);
  observer.observe(cottage);
  observer.observe(door);

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  stage.addEventListener('pointermove',event=>{
    if (!finePointer.matches || event.pointerType !== 'mouse' || reduce.matches ||
        document.body.dataset.reduceMotion === 'true' || !stageWidth || !stageHeight) return;
    const box = stage.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    world.style.setProperty('--land-x', `${-x * 16}px`);
    world.style.setProperty('--land-y', `${-y * 11}px`);
  }, {passive:true});
  stage.addEventListener('pointerleave',()=>{
    world.style.removeProperty('--land-x');
    world.style.removeProperty('--land-y');
  });

  return async function arrive() {
    drawPath();
    if (!entry || reduce.matches || document.body.dataset.reduceMotion === 'true' ||
        document.body.dataset.mode === 'hidden' || document.visibilityState !== 'visible') return;

    const imageReady = await Promise.race([
      Promise.all([atlas.decode(),house.decode()]).then(()=>true,()=>false),
      new Promise(resolve=>setTimeout(()=>resolve(false),900))
    ]);
    if (!imageReady || !document.body.classList.contains('house-home')) return;
    drawPath();
    const totalLength = trail.getTotalLength();
    if (!totalLength) return;

    const intro = world.parentElement;
    intro.classList.add('house-arriving');
    cottage.inert = true;
    walker.hidden = false;
    skip.hidden = false;
    let frame, timer, started;

    await new Promise(resolve => {
      function finish() {
        const restoreFocus = document.activeElement === skip;
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        walker.hidden = skip.hidden = true;
        intro.classList.remove('house-arriving');
        door.classList.remove('entry-open');
        world.style.removeProperty('transform');
        cottage.inert = false;
        skip.onclick = null;
        if(restoreFocus)door.focus({preventScroll:true});
        resolve();
      }

      function step(now) {
        if (reduce.matches || document.body.dataset.reduceMotion === 'true' ||
            !document.body.classList.contains('house-home')) {finish();return;}
        started ??= now;
        const elapsed = now - started;
        const t = Math.min(1, elapsed / duration);
        const walking = Math.min(1, t / .93);
        const easedWalk = walking * (.64 + .36 * walking);
        const distance = .09 + .91 * easedWalk;
        const point = trail.getPointAtLength(distance * trail.getTotalLength());
        const entering = Math.max(0,(t - .8) / .2);
        const blend = Math.min(1, Math.max(0,(t - .83) / .17));
        const zoom = 1 + .09 * (1 - blend * blend * (3 - 2 * blend));
        const trackX = stageWidth * .4 - point.x * zoom;
        const trackY = stageHeight * .78 - point.y * zoom;
        const shiftX = Math.max(stageWidth * (1 - zoom), Math.min(0,trackX));
        const shiftY = Math.max(stageHeight * (1 - zoom), Math.min(0,trackY));
        world.style.transform = `translate(${shiftX}px,${shiftY}px) scale(${zoom})`;
        walker.style.left = `${point.x}px`;
        walker.style.top = `${point.y - Math.sin(entering*Math.PI)*12}px`;
        walker.style.opacity = String(1 - Math.max(0,(t - .86) / .14));
        walker.style.setProperty('--enter-scale',1-entering*.27);
        walker.querySelector('.loading-sprite').style.setProperty('--frame',Math.floor(elapsed/speed)%4);
        door.classList.toggle('entry-open',t>.77);
        if(t<1) frame=requestAnimationFrame(step);
        else finish();
      }

      skip.onclick=finish;
      timer=setTimeout(finish,duration+500);
      step(performance.now());
    });
  };
}
