// Header nav on narrow screens: scrolls as a strip, fades the clipped edges, and keeps the current page in view.
const nav = document.querySelector('.topnav');
if (nav) {
  const edges = () => {
    nav.toggleAttribute('data-fade-start', nav.scrollLeft > 2);
    nav.toggleAttribute('data-fade-end', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2);
  };
  const cur = nav.querySelector('[aria-current="page"]');
  if (cur) nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
  edges();
  nav.addEventListener('scroll', edges, { passive: true });
  addEventListener('resize', edges);
}
