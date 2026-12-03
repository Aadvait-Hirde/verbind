export * from "@/lib/verbind/contracts";

export function downloadFile(content: string, name: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour12: false });
}
