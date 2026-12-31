"use client";

import { FormEvent, useState } from "react";
import { Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type CreatePortfolioCardProps = {
  busy: boolean;
  onCreate: (name: string, initialCash: number) => Promise<boolean>;
};

/** First-run portfolio creation (name + starting cash). */
export function CreatePortfolioCard({ busy, onCreate }: CreatePortfolioCardProps) {
  const [name, setName] = useState("Paper Portfolio");
  const [initialCash, setInitialCash] = useState("100000");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cash = Number(initialCash);
    if (!Number.isFinite(cash) || cash <= 0) {
      setError("Initial cash must be a positive number.");
      return;
    }
    setError("");
    await onCreate(name.trim() || "Paper Portfolio", cash);
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-success-soft text-success">
            <Plus className="h-4 w-4" />
          </span>
          Create Portfolio
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <Label htmlFor="portfolioName" className="mb-2">
              Name
            </Label>
            <Input
              id="portfolioName"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="initialCash" className="mb-2">
              Initial Cash
            </Label>
            <Input
              id="initialCash"
              inputMode="decimal"
              value={initialCash}
              onChange={(event) => setInitialCash(event.target.value)}
              required
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            className="h-10 w-full rounded-lg font-semibold"
            variant="brand"
            disabled={busy}
            type="submit"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Create
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
