let polling = false;
let fetching = false;
let messageCount = 0;
let superChatCount = 0;
let memberCount = 0;
let chatTimer = null;
let seenIds = new Set();

const chatMessages = document.getElementById("chatMessages");
const startBtn = document.getElementById("startBtn");
const errorMessage = document.getElementById("errorMessage");

startBtn.addEventListener("click", startChat);

async function startChat() {
  const videoUrl = document.getElementById("videoUrl").value.trim();
  errorMessage.textContent = "";
  document.getElementById("streamTitle").textContent = "";

  if (!videoUrl) {
    errorMessage.textContent = "Enter a YouTube live-stream URL.";
    return;
  }

  stopPolling();
  startBtn.disabled = true;
  startBtn.textContent = "Connecting...";

  try {
    const response = await fetch("/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not connect to YouTube.");

    resetViewer();
    document.getElementById("streamTitle").textContent = data.title || "";
    setStatus("Connected", true);
    polling = true;
    startBtn.textContent = "Connected";
    await pollMessages();
  } catch (error) {
    errorMessage.textContent = error.message;
    startBtn.disabled = false;
    startBtn.textContent = "Start Chat";
    setStatus("Disconnected", false);
  }
}

function resetViewer() {
  messageCount = 0;
  superChatCount = 0;
  memberCount = 0;
  seenIds = new Set();
  chatMessages.replaceChildren();
  updateStats();
  addSystemMessage("Connected. Waiting for new chat messages...");
}

function stopPolling() {
  polling = false;
  fetching = false;
  if (chatTimer) clearTimeout(chatTimer);
  chatTimer = null;
}

async function pollMessages() {
  if (!polling || fetching) return;
  fetching = true;
  let nextDelay = 5000;

  try {
    const response = await fetch("/api/messages");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to retrieve messages.");

    for (const item of (data.items || [])) displayMessage(item);
    nextDelay = Math.max(1000, Number(data.pollingIntervalMillis) || 5000);
    setStatus(data.status === "ENDED" ? "Stream ended" : "Connected", data.status !== "ENDED");
    document.getElementById("lastUpdate").textContent = "Updated " + new Date().toLocaleTimeString();

    if (data.status === "ENDED") {
      stopPolling();
      startBtn.disabled = false;
      startBtn.textContent = "Start Chat";
    }
  } catch (error) {
    console.error(error);
    errorMessage.textContent = error.message;
    setStatus("Connection issue", false);
    nextDelay = 8000;
  } finally {
    fetching = false;
    if (polling) chatTimer = setTimeout(pollMessages, nextDelay);
  }
}

function displayMessage(item) {
  if (item.messageId && seenIds.has(item.messageId)) return;
  if (item.messageId) seenIds.add(item.messageId);

  const type = String(item.eventType || "").toLowerCase();
  const isSuper = type.includes("superchat") || type.includes("supersticker");
  const isMember = type.includes("sponsor") || type.includes("membership") || type.includes("membermilestone");
  const isSystem = ![
    "textmessageevent", "superchatevent", "superstickerevent",
    "newchatevent", "membermilestonechatevent", "newmembermessageevent"
  ].includes(type);

  const row = document.createElement("div");
  row.className = "message";
  if (isSuper) row.classList.add("super-chat");
  if (isMember) row.classList.add("membership");

  if (isSystem && !item.messageText) {
    const event = document.createElement("div");
    event.className = "event-message";
    event.textContent = type.replace(/([A-Z])/g, " $1");
    row.appendChild(event);
    chatMessages.appendChild(row);
    scrollToBottom();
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
  name.textContent = item.authorName || "YouTube User";
  top.appendChild(name);

  (item.authorBadges || []).forEach((badgeText) => {
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = badgeText;
    if (badgeText === "OWNER") badge.classList.add("owner");
    if (badgeText === "MODERATOR") badge.classList.add("moderator");
    if (badgeText === "MEMBER") badge.classList.add("member");
    top.appendChild(badge);
  });

  const time = document.createElement("span");
  time.className = "time";
  time.textContent = item.publishedAt ? new Date(item.publishedAt).toLocaleTimeString() : "";
  top.appendChild(time);

  const message = document.createElement("div");
  message.className = "message-text";
  message.textContent = item.messageText || eventLabel(type);

  content.append(top, message);

  if (isSuper && item.superChatAmount) {
    const amount = document.createElement("div");
    amount.className = "super-amount";
    amount.textContent = item.superChatAmount;
    content.appendChild(amount);
    superChatCount++;
  }
  if (isMember) memberCount++;

  row.append(avatar, content);
  removeEmptyState();
  chatMessages.appendChild(row);
  messageCount++;
  updateStats();
  scrollToBottom();
}

function eventLabel(type) {
  const labels = {
    newchatevent: "joined the chat",
    membermilestonechatevent: "celebrated a membership milestone",
    newmembermessageevent: "became a channel member",
    giftmembershipreceivedevent: "received a gifted membership",
    giftmembershipevent: "gifted a membership"
  };
  return labels[type] || type;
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
