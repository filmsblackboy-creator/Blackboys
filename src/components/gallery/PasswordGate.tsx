import { Loader2, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface PasswordGateProps {
  onSubmit: (password: string) => Promise<void> | void;
  loading?: boolean;
  error?: string | null;
  albumTitle?: string;
}

export function PasswordGate({ onSubmit, loading, error, albumTitle }: PasswordGateProps) {
  const [password, setPassword] = useState("");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!password.trim()) return;
    void onSubmit(password);
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-black/50 p-8 backdrop-blur-md"
      >
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-gold/10">
            <LockKeyhole className="h-5 w-5 text-gold" />
          </div>
          <h2 className="font-display text-2xl tracking-wide text-white">Galeria protegida</h2>
          <p className="mt-1 text-sm text-white/60">
            {albumTitle ? `Digite a senha para acessar "${albumTitle}".` : "Digite a senha para acessar esta galeria."}
          </p>
        </div>

        <Input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Senha de acesso"
          autoFocus
          className="border-white/15 bg-white/5 text-white placeholder:text-white/40"
        />
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <Button type="submit" className="mt-4 w-full" disabled={loading || !password.trim()}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Acessar galeria"}
        </Button>
        <p className="mt-3 text-center text-[11px] uppercase tracking-[0.2em] text-white/30">
          Blackboy Photography
        </p>
      </form>
    </div>
  );
}
