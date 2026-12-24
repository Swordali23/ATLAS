"use client";

import { Compass } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, Empty } from "@/components/ui/basics";
import { Page } from "@/components/layout/page";

export default function NotFound() {
  return <Page title="Page introuvable"><Card><Empty icon={Compass} title="Rien à cette adresse" action={<Button asChild><Link href="/">Revenir à l’accueil</Link></Button>}>Le lien est peut-être ancien.</Empty></Card></Page>;
}
