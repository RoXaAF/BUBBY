const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce) {
  document.documentElement.classList.add('motion');
  const reveal = () => {
    for (const section of document.querySelectorAll('.reveal:not(.in)')) {
      if (section.getBoundingClientRect().top < window.innerHeight - 24) section.classList.add('in');
    }
  };
  addEventListener('scroll', reveal, {passive: true});
  addEventListener('resize', reveal);
  reveal();
}

const hosted = location.protocol === 'http:' || location.protocol === 'https:';
if (hosted && location.pathname.includes('/website')) {
  for (const link of document.querySelectorAll('[data-studio]')) link.setAttribute('href', '/');
}
const drawer = document.querySelector('.drawer');
if (drawer) {
  for (const link of drawer.querySelectorAll('a')) {
    link.addEventListener('click', () => { drawer.open = false; });
  }
}
