import { Fragment, type ReactNode } from "react";

/** A sentence with something in it that isn't plain text (a link, bold, Korean). Each {name} in `text` is that part:
 *  <Rich text={t("Type {phrase} to continue.")} parts={{ phrase: <strong>…</strong> }} />. The whole sentence is one
 *  text, so another language can put the part where it belongs. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((piece, i) => {
        const name = /^\{(\w+)\}$/.exec(piece)?.[1];
        return <Fragment key={i}>{name && name in parts ? parts[name] : piece}</Fragment>;
      })}
    </>
  );
}
