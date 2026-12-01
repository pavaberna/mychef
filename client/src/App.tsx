import { useEffect, useState } from "react";

type Health = {
  status: string;
  db: string;
  time?: string;
};

function App() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then(setHealth);
  }, []);

  return (
    <main className="min-h-screen bg-stone-50 flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow p-8">
        <h1 className="text-2xl font-bold">MyChef</h1>
        <pre className="mt-4 bg-stone-100 rounded-lg p-4 text-sm">
          {health ? JSON.stringify(health, null, 2) : "Betöltés..."}
        </pre>
      </div>
    </main>
  );
}

export default App;
