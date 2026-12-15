"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import { Button, FormMessage, Input, Label, type FormState } from "@/components/ui";
import { createRace, updateRace } from "./actions";

const MAX_SIDE = 1600;

/** Shrink a photo in the browser, so full-size phone pictures upload quickly and within the size limit. */
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent logos would otherwise turn black as JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not read picture");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export type RaceFormValues = {
  id: string;
  name: string;
  race_on: string;
  entries_close_on: string;
  cost: string;
  distance: string;
  link: string;
};

export function RaceForm({ race }: { race?: RaceFormValues }) {
  const photosRef = useRef<HTMLInputElement>(null);
  const [state, dispatch, pending] = useActionState(async (prev: FormState, formData: FormData): Promise<FormState> => {
    const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    formData.delete("photos");
    if (files.length > 6) return { error: "Add up to 6 pictures at a time." };
    try {
      for (const f of await Promise.all(files.map(shrink))) formData.append("photos", f);
    } catch {
      return { error: "One of those pictures couldn't be opened. Try a JPG or PNG." };
    }
    const result = await (race ? updateRace : createRace)(prev, formData);
    if (result?.ok && photosRef.current) photosRef.current.value = "";
    return result;
  }, null);

  // Submitted by hand rather than with `action`, so a mistake doesn't clear what was typed.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {race && <input type="hidden" name="id" value={race.id} />}
      <div>
        <Label htmlFor="name">Race</Label>
        <Input id="name" name="name" required maxLength={120} defaultValue={race?.name} placeholder="Double Century" autoComplete="off" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="race_on">Race date</Label>
          <Input id="race_on" name="race_on" type="date" required defaultValue={race?.race_on} />
        </div>
        <div>
          <Label htmlFor="entries_close_on">Entries close</Label>
          <Input id="entries_close_on" name="entries_close_on" type="date" defaultValue={race?.entries_close_on} />
        </div>
        <div>
          <Label htmlFor="cost">Cost per rider (R)</Label>
          <Input id="cost" name="cost" inputMode="decimal" defaultValue={race?.cost} placeholder="850" autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="distance">Distance (km)</Label>
          <Input id="distance" name="distance" inputMode="decimal" defaultValue={race?.distance} placeholder="202" autoComplete="off" />
        </div>
      </div>
      <div>
        <Label htmlFor="link">Race link</Label>
        <Input id="link" name="link" inputMode="url" defaultValue={race?.link} placeholder="www.race.co.za" autoComplete="off" maxLength={500} />
      </div>
      <div>
        <Label htmlFor="photos">{race ? "Add pictures" : "Pictures"}</Label>
        <Input ref={photosRef} id="photos" name="photos" type="file" accept="image/*" multiple className="py-2 text-sm" />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : race ? "Save race" : "Add race"}
      </Button>
    </form>
  );
}
