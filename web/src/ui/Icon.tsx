const PATHS = {
  play: 'M4 2.5v11l9-5.5z', pause: 'M4 2.5h3v11H4zM9 2.5h3v11H9z',
  prev: 'M12.5 2.5v11L5.5 8zM3 2.5h1.8v11H3z', next: 'M3.5 2.5v11l7-5.5zM11.2 2.5H13v11h-1.800z',
  swap: 'M5 2 1.500 5.500 5 9V6.500h7v-2H5zM11 7v2.500H4v2h7V14l3.500-3.500z',
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
