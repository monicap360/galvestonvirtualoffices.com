"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { houseImages } from "../shared";

export function PhotoGallery() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);

  return <>
    <div className="grid grid-cols-[1.2fr_1fr] gap-1.5 overflow-hidden rounded-2xl border border-emerald-100 sm:rounded-3xl" aria-label="Property photos">
      {houseImages.map((photo, index) => (
        <button key={photo.src} type="button" className="relative block overflow-hidden bg-emerald-50 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-emerald-800"
          onClick={() => { setSelected(index); dialog.current?.showModal(); }} aria-label={`Enlarge ${index === 0 ? "kitchen" : "bedroom"} photo`}>
          <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes="55vw" className="h-52 w-full object-cover hover:brightness-95 sm:h-96" preload={index === 0} />
        </button>
      ))}
    </div>
    <dialog ref={dialog} aria-label="Enlarged property photo" className="m-auto max-h-[92vh] w-[min(94vw,900px)] rounded-2xl bg-white p-4 text-slate-950 shadow-2xl backdrop:bg-slate-950/85">
      <form method="dialog" className="flex justify-end">
        <button className="mb-2 min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-bold">Close</button>
      </form>
      <Image src={houseImages[selected].src} alt={houseImages[selected].alt} width={houseImages[selected].width} height={houseImages[selected].height} sizes="90vw" className="max-h-[75vh] w-full object-contain" />
    </dialog>
  </>;
}
