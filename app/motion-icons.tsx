// Os mesmos desenhos do vídeo de apresentação: pasta, grelha, link e selfie.
const shapes = {
  folder: <><path d="M9 15a4 4 0 0 1 4-4h8l4 4h10a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z" fill="#fff" /><path d="M24 20v10m-5-4 5 5 5-5" stroke="#7655ff" strokeWidth="2.6" /></>,
  grid: <g fill="#fff">{[9, 19.5, 30].flatMap((y, row) => [9, 19.5, 30].map((x, column) => <rect key={`${x}-${y}`} x={x} y={y} width="9" height="9" rx="2.5" opacity={(row + column) % 2 ? .6 : 1} />))}</g>,
  link: <g stroke="#fff" strokeWidth="3.2" transform="rotate(-40 24 24)"><rect x="9" y="18.5" width="18" height="11" rx="5.5" /><rect x="21" y="18.5" width="18" height="11" rx="5.5" /></g>,
  selfie: <><path d="M8 15v-3a4 4 0 0 1 4-4h3M33 8h3a4 4 0 0 1 4 4v3M40 33v3a4 4 0 0 1-4 4h-3M15 40h-3a4 4 0 0 1-4-4v-3" stroke="#fff" strokeWidth="3" /><circle cx="24" cy="19" r="6" fill="#fff" /><rect x="14" y="27.5" width="20" height="9" rx="4.5" fill="#fff" /></>,
};

export default function MotionIcon({ name }: { name: keyof typeof shapes }) {
  return <svg className="motion-icon" viewBox="0 0 48 48" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect width="48" height="48" rx="13" fill="#7655ff" />{shapes[name]}
  </svg>;
}
