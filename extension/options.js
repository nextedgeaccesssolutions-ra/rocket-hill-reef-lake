const AUREA = "https://rocket-hill-reef-lake.grok.me";
const input = document.getElementById("url");
const keyInput = document.getElementById("key");
const status = document.getElementById("status");

chrome.storage.local.get({ appUrl: AUREA, groqKey: "" }, ({ appUrl, groqKey }) => {
  input.value = appUrl || AUREA;
  keyInput.value = groqKey || "";
});

document.getElementById("save").addEventListener("click", () => {
  const raw = input.value.trim();
  const key = keyInput.value.trim();
  if (raw && !/^https?:\/\//i.test(raw)) {
    status.textContent = "Link must start with http:// or https://";
    return;
  }
  if (key && !/^gsk_/.test(key)) {
    status.textContent = "The Groq key should start with gsk_.";
    return;
  }
  chrome.storage.local.set({ appUrl: raw || AUREA, groqKey: key }, () => {
    status.textContent = key ? "Saved. Auto trade can call Groq." : "Saved. Auto trade needs a Groq key.";
  });
});
