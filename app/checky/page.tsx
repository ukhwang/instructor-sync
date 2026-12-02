import type { Metadata } from "next";

import { CheckyGallery } from "@/components/checky/CheckyGallery";

export const metadata: Metadata = {
  title: "체키 갤러리 — 운동숙제",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export default function CheckyGalleryPage() {
  return <CheckyGallery />;
}
