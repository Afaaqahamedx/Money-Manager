export const routeName = (hash, routes) => {
  const name = hash.replace(/^#/, '');
  return Object.hasOwn(routes, name) ? name : 'home';
};
export function startRouter(routes, view, onChange) {
  const render = () => {
    const name = routeName(location.hash, routes);
    view.replaceChildren(...routes[name]());
    view.classList.remove('enter');
    void view.offsetWidth; // restart the transition
    view.classList.add('enter');
    onChange(name);
    scrollTo(0, 0);
  };
  addEventListener('hashchange', () => { render(); view.focus({ preventScroll: true }); });
  render();
}
