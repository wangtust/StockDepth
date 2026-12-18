import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PortfolioState } from '../use-portfolio';

export function CreatePortfolioForm({ state }: { state: PortfolioState }) {
  const {
    portfolio, handleCreatePortfolio, portfolioName, setPortfolioName, initialCash,
    setInitialCash, busy
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Create Portfolio</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleCreatePortfolio}>
          <div>
            <Label htmlFor="portfolioName" className="mb-2">
              Name
            </Label>
            <Input
              id="portfolioName"
              value={portfolioName}
              onChange={(event) => setPortfolioName(event.target.value)}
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
          <Button
            className="w-full rounded-md"
            disabled={busy === 'portfolio'}
            type="submit"
          >
            {busy === 'portfolio' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
