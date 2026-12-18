import type { EditionGuideItem } from "@/lib/i18n";

export type EditionPlatform = "android" | "windows";

/** Sent by the edition guide so the download panel can preselect the edition the visitor picked. */
export const CHOOSE_EDITION_EVENT = "lunaria:choose-edition";

export interface ChooseEditionDetail {
  platform: EditionPlatform;
  id: EditionGuideItem["id"];
}

export function chooseEdition(detail: ChooseEditionDetail) {
  window.dispatchEvent(new CustomEvent<ChooseEditionDetail>(CHOOSE_EDITION_EVENT, { detail }));
}
