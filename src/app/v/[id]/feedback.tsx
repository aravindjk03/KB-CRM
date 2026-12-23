"use client";

import { useState } from "react";
import { Star } from "lucide-react";

export function Feedback({ id }: { id: string }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [done, setDone] = useState(false);
  if (done) return <p className="font-medium">Thank you for the feedback!</p>;
  return (
    <div className="space-y-4">
      <div className="flex gap-2 text-3xl">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`} className={n <= rating ? "text-amber-500" : "text-stone-300"}><Star className="h-8 w-8 fill-current" aria-hidden /></button>)}</div>
      <textarea className="input" rows={3} placeholder="What did you like? Anything that didn't work for you?" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn-primary w-full" disabled={!rating} onClick={async () => { await fetch(`/api/public/visits/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, feedback: text || undefined }) }); setDone(true); }}>Send feedback</button>
    </div>
  );
}
