// “Twelve rules of craft”, rule 10. CSS and Web Animations read the same clock.
export function token(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
export function duration(name: string) {
  const value = token(name);
  return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
}
export function timing(time: string, curve = '--ease') {
  return { duration: duration(time), easing: token(curve) };
}

export function motionAllowed() {
  return (
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !['still', 'off'].includes(document.documentElement.dataset.effects ?? 'full')
  );
}
