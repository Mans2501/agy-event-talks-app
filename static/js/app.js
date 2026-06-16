// State management
let releaseFeedData = [];
let selectedUpdateIds = new Set();
let isSyncing = false;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const bulkTweetBtn = document.getElementById('bulk-tweet-btn');
const lastUpdatedTime = document.getElementById('last-updated-time');
const selectionCountLabel = document.getElementById('selection-count');
const loadingContainer = document.getElementById('loading-container');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const feedContainer = document.getElementById('feed-container');
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');
const retryBtn = document.getElementById('retry-btn');

// Fetch notes from server
async function fetchReleaseNotes() {
    if (isSyncing) return;
    
    setLoadingState(true);
    showToast("Syncing latest BigQuery release notes...");
    
    // Add rotating class to the refresh icon
    const refreshIcon = refreshBtn.querySelector('.btn-icon');
    if (refreshIcon) refreshIcon.classList.add('rotate-spinner');
    
    try {
        const response = await fetch('/api/notes');
        const result = await response.json();
        
        if (result.success && result.data) {
            releaseFeedData = result.data;
            renderFeed(releaseFeedData);
            updateLastUpdatedTime();
            showToast("Feed successfully updated!");
            
            // Clear selection on refresh
            selectedUpdateIds.clear();
            updateSelectionUI();
        } else {
            showError(result.error || "An error occurred parsing the feed.");
        }
    } catch (err) {
        showError(err.message || "Failed to communicate with Flask backend.");
    } finally {
        setLoadingState(false);
        if (refreshIcon) refreshIcon.classList.remove('rotate-spinner');
    }
}

// Set loading UI states
function setLoadingState(loading) {
    isSyncing = loading;
    refreshBtn.disabled = loading;
    if (loading) {
        loadingContainer.classList.remove('hidden');
        feedContainer.classList.add('hidden');
        errorContainer.classList.add('hidden');
    } else {
        loadingContainer.classList.add('hidden');
    }
}

// Show error state
function showError(msg) {
    errorMessage.textContent = msg;
    errorContainer.classList.remove('hidden');
    feedContainer.classList.add('hidden');
    showToast("Failed to fetch release notes.", true);
}

// Update last sync time label
function updateLastUpdatedTime() {
    const now = new Date();
    lastUpdatedTime.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Toast Notifications helper
let toastTimeout;
function showToast(message, isError = false) {
    clearTimeout(toastTimeout);
    toastMessage.textContent = message;
    
    if (isError) {
        toast.style.borderColor = 'var(--color-issue)';
    } else {
        toast.style.borderColor = 'var(--accent-primary)';
    }
    
    toast.classList.remove('hidden');
    toastTimeout = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3500);
}

// Render dynamic feed elements
function renderFeed(data) {
    feedContainer.innerHTML = '';
    
    if (data.length === 0) {
        feedContainer.innerHTML = `
            <div class="glass-card error-container">
                <i class="fa-solid fa-folder-open error-icon" style="color: var(--text-muted)"></i>
                <h3>No Release Notes Found</h3>
                <p>The BigQuery release notes feed was empty.</p>
            </div>
        `;
        feedContainer.classList.remove('hidden');
        return;
    }
    
    data.forEach(entry => {
        const dateSection = document.createElement('div');
        dateSection.className = 'date-section';
        
        // Date Section Header
        dateSection.innerHTML = `
            <div class="date-header">
                <span class="date-title">${entry.date}</span>
                <div class="date-divider"></div>
                <a href="${entry.link}" target="_blank" class="date-link" title="Open official day notes">
                    View Docs <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </a>
            </div>
        `;
        
        // Individual update cards
        entry.updates.forEach(update => {
            const card = document.createElement('div');
            card.className = `release-card glass-card category-${update.category.toLowerCase()}`;
            card.dataset.id = update.id;
            
            // Generate icon based on Category
            let catIcon = 'fa-circle-info';
            if (update.category.toLowerCase() === 'feature') catIcon = 'fa-sparkles';
            else if (update.category.toLowerCase() === 'issue') catIcon = 'fa-circle-exclamation';
            else if (update.category.toLowerCase() === 'breaking') catIcon = 'fa-triangle-exclamation';
            else if (update.category.toLowerCase() === 'announcement') catIcon = 'fa-bullhorn';
            else if (update.category.toLowerCase() === 'change') catIcon = 'fa-rotate';

            card.innerHTML = `
                <div class="selection-indicator">
                    <div class="check-bubble">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
                <div class="badge-col">
                    <span class="category-badge">
                        <i class="fa-solid ${catIcon}"></i> ${update.category}
                    </span>
                </div>
                <div class="card-content-area">
                    ${update.body}
                </div>
                <div class="share-action-area">
                    <button class="btn-card-tweet" title="Tweet this update only" data-tweet-text="${encodeURIComponent(update.tweet_text)}">
                        <i class="fa-brands fa-x-twitter"></i>
                    </button>
                </div>
            `;
            
            // Card selection click event
            card.addEventListener('click', (e) => {
                // Prevent selection logic if clicking on actual links or share buttons inside
                if (e.target.closest('a') || e.target.closest('.share-action-area')) {
                    return;
                }
                
                toggleUpdateSelection(update.id, card);
            });
            
            // Single Card Share Button Action
            const cardTweetBtn = card.querySelector('.btn-card-tweet');
            cardTweetBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const tweetText = decodeURIComponent(cardTweetBtn.dataset.tweetText);
                openTwitterShare(tweetText);
            });
            
            dateSection.appendChild(card);
        });
        
        feedContainer.appendChild(dateSection);
    });
    
    feedContainer.classList.remove('hidden');
}

// Toggle update selection
function toggleUpdateSelection(updateId, cardElement) {
    if (selectedUpdateIds.has(updateId)) {
        selectedUpdateIds.delete(updateId);
        cardElement.classList.remove('selected');
    } else {
        selectedUpdateIds.add(updateId);
        cardElement.classList.add('selected');
    }
    updateSelectionUI();
}

// Update Bulk Tweet action bar state
function updateSelectionUI() {
    const count = selectedUpdateIds.size;
    selectionCountLabel.textContent = `${count} selected`;
    
    if (count > 0) {
        bulkTweetBtn.classList.remove('disabled');
        bulkTweetBtn.disabled = false;
        selectionCountLabel.classList.add('highlight');
    } else {
        bulkTweetBtn.classList.add('disabled');
        bulkTweetBtn.disabled = true;
        selectionCountLabel.classList.remove('highlight');
    }
}

// Twitter Web Intent open
function openTwitterShare(text) {
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer,width=600,height=400');
}

// Bulk Tweet Handler
bulkTweetBtn.addEventListener('click', () => {
    if (selectedUpdateIds.size === 0) return;
    
    // Find all selected updates
    const selectedUpdates = [];
    releaseFeedData.forEach(entry => {
        entry.updates.forEach(update => {
            if (selectedUpdateIds.has(update.id)) {
                // Strip tags from body to build content text
                const textOnly = update.body.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
                selectedUpdates.push({
                    category: update.category,
                    date: entry.date,
                    content: textOnly
                });
            }
        });
    });
    
    if (selectedUpdates.length === 0) return;
    
    // Construct aggregated tweet
    let aggregatedText = "";
    if (selectedUpdates.length === 1) {
        aggregatedText = releaseFeedData
            .flatMap(entry => entry.updates)
            .find(update => update.id === Array.from(selectedUpdateIds)[0]).tweet_text;
    } else {
        // Build thread or summarized tweet listing
        aggregatedText = `Google Cloud BigQuery Updates Thread 🧵\n\n`;
        selectedUpdates.forEach((up, idx) => {
            const line = `${idx + 1}. [${up.category}] ${up.content}\n`;
            if (aggregatedText.length + line.length < 240) { // Keep space for hashtags/urls
                aggregatedText += line;
            }
        });
        aggregatedText += `\n#BigQuery #GoogleCloud`;
        
        // Truncate safely if it still overruns
        if (aggregatedText.length > 280) {
            aggregatedText = aggregatedText.substring(0, 277) + "...";
        }
    }
    
    openTwitterShare(aggregatedText);
});

// Event Listeners
refreshBtn.addEventListener('click', fetchReleaseNotes);
retryBtn.addEventListener('click', fetchReleaseNotes);

// Initial execution
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
});
