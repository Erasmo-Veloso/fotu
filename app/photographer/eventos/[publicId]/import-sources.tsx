"use client";

import { StudioIcon } from "../../studio-shell";
import Image from "next/image";

export type ImportSource = "computer" | "google-drive";

function GoogleDriveIcon() {
  return <Image src="/google-drive.svg" width={34} height={32} alt="" aria-hidden="true" unoptimized/>;
}

const sources: { id: ImportSource; title: string; description: string }[] = [
  { id: "computer", title: "Computador", description: "Pasta ou ficheiros locais" },
  { id: "google-drive", title: "Google Drive", description: "Pasta na sua conta Google" },
];

export default function ImportSources({ selected, onSelect, disabled }: {
  selected: ImportSource; onSelect: (source: ImportSource) => void; disabled: boolean;
}) {
  return <div className="import-sources" role="group" aria-label="Origem das fotografias">
    {sources.map(source => <button key={source.id} type="button" className="import-source"
      aria-pressed={selected === source.id} disabled={disabled} onClick={() => onSelect(source.id)}>
      <span className={`import-source-icon ${source.id}`}>
        {source.id === "google-drive" ? <GoogleDriveIcon/> : <StudioIcon name="upload" size={27}/>}
      </span>
      <span className="import-source-copy"><strong>{source.title}</strong><small>{source.description}</small></span>
      <span className="import-source-check" aria-hidden="true">{selected === source.id ? "✓" : ""}</span>
    </button>)}
  </div>;
}
