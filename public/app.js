let offset = 0;
let polling = false;
let fetching = false;
let messageCount = 0;
let superChatCount = 0;
let memberCount = 0;
let chatInterval = null;

const chatMessages = document.getElementById("chatMessages");
const startBtn = document.getElementById("startBtn");
const errorMessage = document.getElementById("errorMessage");

startBtn.addEventListener("click", startChat);

async function startChat() {
  const videoUrl = document.getElementById("videoUrl").value.trim();
  errorMessage.textContent = "";

  if (!videoUrl) {
    errorMessage.textContent = "Enter a YouTube video URL.";
    return;
  }

  stopPolling();
  startBtn.disabled = true;
  startBtn.textContent = "Starting...";

  try {
    const response = await fetch("/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not start scraper.");

    offset = 0;
    messageCount = 0;
    superChatCount = 0;
    memberCount = 0;
    chatMessages.innerHTML = "";
    updateStats();
    setStatus("Starting", false);

    polling = true;
    startBtn.textContent = "Running";
    await pollMessages();
    chatInterval = setInterval(pollMessages, 2000);
  } catch (error) {
    errorMessage.textContent = error.message;
    startBtn.disabled = false;
    startBtn.textContent = "Start Chat";
    setStatus("Disconnected", false);
  }
}

function stopPolling() {
  polling = false;
  fetching = false;
  if (chatInterval) clearInterval(chatInterval);
  chatInterval = null;
}

async function pollMessages() {
  if (!polling || fetching) return;
  fetching = true;

  try {
    const response = await fetch(`/api/messages?offset=${offset}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to retrieve messages.");

    for (const item of (data.items || [])) displayMessage(item);
    offset += (data.items || []).length;

    setStatus("Connected", true);
    document.getElementById("lastUpdate").textContent =
      "Updated " + new Date().toLocaleTimeString();

    await checkStatus();
  } catch (error) {
    console.error(error);
    setStatus("Reconnecting", false);
  } finally {
    fetching = false;
  }
}

async function checkStatus() {
  try {
    const response = await fetch("/api/status");
    const data = await response.json();

    if (["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(data.status)) {
      stopPolling();
      setStatus(data.status, false);
      startBtn.disabled = false;
      startBtn.textContent = "Start Chat";
    }
  } catch (error) {
    console.error("Status check failed:", error);
  }
}

function displayMessage(item) {
  const eventType = String(item.eventType || "message").toLowerCase();
  const username = item.authorName || "YouTube User";
  const text = item.messageText || "";
  const messageId = item.messageId;

  if (messageId && document.getElementById("msg-" + safeId(messageId))) return;

  if (eventType === "error") {
    addSystemMessage("Scraper error: " + text);
    return;
  }

  const row = document.createElement("div");
  row.className = "message";

  if (eventType.includes("super_chat") || eventType.includes("super_sticker")) {
    row.classList.add("super-chat");
    superChatCount++;
  }

  if (eventType.includes("membership")) {
    row.classList.add("membership");
    memberCount++;
  }

  if (eventType.includes("moderation") || eventType === "system") {
    const eventText = document.createElement("div");
    eventText.className = "event-message";
    eventText.textContent = text || eventType;
    row.appendChild(eventText);
    chatMessages.appendChild(row);
    scrollToBottom();
    updateStats();
    return;
  }

  const avatar = document.createElement("img");
  avatar.className = "avatar";
  avatar.src = item.authorPhotoUrl || "";
  avatar.alt = "";
  avatar.onerror = () => { avatar.style.visibility = "hidden"; };

  const content = document.createElement("div");
  content.className = "message-content";

  const top = document.createElement("div");
  top.className = "message-top";

  const name = document.createElement("span");
  name.className = "username";
  name.textContent = username;
  top.appendChild(name);

  const badges = Array.isArray(item.authorBadges) ? item.authorBadges : [];
  badges.forEach((badge) => {
    const badgeText = typeof badge === "string" ? badge : badge?.type || badge?.label || "";
    if (!badgeText) return;

    const label = document.createElement("span");
    label.className = "badge";
    const normalized = badgeText.toUpperCase();
    if (normalized.includes("OWNER")) label.classList.add("owner");
    if (normalized.includes("MODERATOR")) label.classList.add("moderator");
    if (normalized.includes("MEMBER")) label.classList.add("member");
    label.textContent = badgeText;
    top.appendChild(label);
  });

  const time = document.createElement("span");
  time.className = "time";
  time.textContent = item.publishedAt
    ? new Date(item.publishedAt).toLocaleTimeString()
    : "";
  top.appendChild(time);

  const message = document.createElement("div");
  message.className = "message-text";
  message.textContent = text;

  content.appendChild(top);
  content.appendChild(message);

  if (eventType.includes("super_chat")) {
    const amount = document.createElement("div");
    amount.className = "super-amount";
    amount.textContent = `${item.superChatCurrency || ""} ${item.superChatAmount ?? ""}`.trim();
    content.appendChild(amount);
  }

  if (eventType.includes("membership")) {
    const membership = document.createElement("div");
    membership.className = "super-amount";
    membership.textContent = item.membershipLevel || "Channel Membership";
    content.appendChild(membership);
  }

  row.appendChild(avatar);
  row.appendChild(content);
  if (messageId) row.id = "msg-" + safeId(messageId);

  removeEmptyState();
  chatMessages.appendChild(row);
  messageCount++;
  updateStats();
  scrollToBottom();
}

function safeId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, "_");
}

function removeEmptyState() {
  const empty = chatMessages.querySelector(".empty-state");
  if (empty) empty.remove();
}

function addSystemMessage(text) {
  removeEmptyState();
  const row = document.createElement("div");
  row.className = "message event-message";
  row.textContent = text;
  chatMessages.appendChild(row);
  scrollToBottom();
}

function updateStats() {
  document.getElementById("messageCount").textContent = messageCount;
  document.getElementById("superChatCount").textContent = superChatCount;
  document.getElementById("memberCount").textContent = memberCount;
}

function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function setStatus(text, connected) {
  document.getElementById("statusText").textContent = text;
  document.getElementById("statusDot").classList.toggle("connected", connected);
}

setStatus("Disconnected", false);
