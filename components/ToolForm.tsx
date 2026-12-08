"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, CONDITIONS, LIMITS } from "@/convex/lib/constants";
import { useAction } from "./ui";

export default function ToolForm() {
  const create = useMutation(api.tools.create);
  const { run, error, busy } = useAction();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [condition, setCondition] = useState<string>("Good");
  const [description, setDescription] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => create({ name, category, condition, description }));
    if (ok) {
      setName("");
      setDescription("");
    }
  }

  return (
    <form className="panel field" onSubmit={submit}>
      <h2>List a tool</h2>
      <div className="row">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} placeholder="Cordless drill" required />
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          Condition
          <select value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <label>
        Short description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIMITS.description} rows={2} placeholder="18V, two batteries, case included" />
      </label>
      {error && <div className="error" role="alert">{error}</div>}
      <div><button className="btn" disabled={busy}>List tool</button></div>
    </form>
  );
}
