export default async function globalSetup() {
  const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8000";
  for (let i = 0; i < 30; i++) {
    try {
      const response = await fetch(`${backendUrl}/health/live`);
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Backend at ${backendUrl} did not become ready within 30 seconds`);
}
