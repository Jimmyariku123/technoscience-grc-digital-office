
/* =====================================================
   TECHNOSCIENCE GRC DIGITAL OFFICE
   Muni University
   Beyond Promises into Performance.
   ===================================================== */

const SUPABASE_URL = "https://bxqnpbwboehtjgcpehmy.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_7COKd07yFSq67vGojSt5TA_VHmWu8zI";

let supabaseClient = null;
let currentUser = null;
let currentProfile = null;
let authMode = "signin";

const $ = id => document.getElementById(id);

function notify(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => toast.classList.remove("show"), 3500);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatDate(value) {
    if (!value) return "Not specified";

    return new Date(value).toLocaleDateString("en-UG", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function isAdmin() {
    return currentProfile?.role === "admin";
}

function requireLogin() {
    if (!currentUser) {
        notify("Please sign in first.");
        openAuth("signin");
        return false;
    }
    return true;
}

/* SUPABASE CONNECTION */

function initialiseSupabase() {
    if (
        SUPABASE_URL.includes("YOUR_SUPABASE") ||
        SUPABASE_ANON_KEY.includes("YOUR_SUPABASE")
    ) {
        $("connectionStatus").textContent = "Setup required";
        return;
    }

    if (!window.supabase) {
        $("connectionStatus").textContent = "Library unavailable";
        return;
    }

    supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );

    $("connectionStatus").textContent = "Connecting...";

    supabaseClient.auth.getSession().then(({ data, error }) => {
        if (error) {
            notify("Could not check your session.");
            return;
        }

        currentUser = data.session?.user || null;

        if (currentUser) {
            loadUserProfile();
        } else {
            updateAccountInterface();
            loadPublicContent();
        }
    });

    supabaseClient.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;

        if (currentUser) {
            loadUserProfile();
        } else {
            currentProfile = null;
            updateAccountInterface();
            updatePermissions();
            loadPublicContent();
        }
    });
}

/* NAVIGATION */

function showView(viewName) {
    document.querySelectorAll(".view").forEach(view => {
        view.classList.remove("active");
    });

    const target = $("view-" + viewName);

    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-link[data-view]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.view === viewName
        );
    });

    $("sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("click", event => {
    const button = event.target.closest("[data-view]");

    if (button) showView(button.dataset.view);
});

$("menuButton").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});

/* AUTHENTICATION */

function openAuth(mode = "signin") {
    if (!supabaseClient) {
        notify("Connect Supabase first.");
        return;
    }

    authMode = mode;

    $("authTitle").textContent =
        mode === "signup" ? "Create Student Account" : "Sign In";

    $("authSubmit").textContent =
        mode === "signup" ? "Create Account" : "Sign In";

    $("authSwitchText").textContent =
        mode === "signup" ? "Already registered?" : "New here?";

    $("authSwitch").textContent =
        mode === "signup" ? "Sign In" : "Create Student Account";

    $("authDialog").showModal();
}

$("authButton").addEventListener("click", () => {
    if (currentUser) {
        showView("home");
    } else {
        openAuth("signin");
    }
});

$("closeAuth").addEventListener("click", () => {
    $("authDialog").close();
});

$("authSwitch").addEventListener("click", () => {
    openAuth(authMode === "signin" ? "signup" : "signin");
});

$("authForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!supabaseClient) return;

    const form = new FormData(event.target);
    const email = form.get("email").trim();
    const password = form.get("password");

    $("authSubmit").disabled = true;

    try {
        let result;

        if (authMode === "signup") {
            result = await supabaseClient.auth.signUp({
                email,
                password
            });
        } else {
            result = await supabaseClient.auth.signInWithPassword({
                email,
                password
            });
        }

        if (result.error) throw result.error;

        if (authMode === "signup" && !result.data.session) {
            notify("Check your email to confirm registration.");
        } else {
            notify("Authentication successful.");
            $("authDialog").close();
        }

        event.target.reset();

    } catch (error) {
        notify(error.message || "Authentication failed.");
    } finally {
        $("authSubmit").disabled = false;
    }
});

$("signOutButton").addEventListener("click", async () => {
    if (!supabaseClient) return;

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        notify(error.message);
        return;
    }

    currentUser = null;
    currentProfile = null;
    notify("You have signed out.");
});

/* USER PROFILE AND PERMISSIONS */

async function loadUserProfile() {
    if (!currentUser || !supabaseClient) return;

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .single();

    if (error) {
        console.error(error);
        notify("Profile could not be loaded.");
        return;
    }

    currentProfile = data;
    updateAccountInterface();
    updatePermissions();
    loadPrivateContent();
}

function updateAccountInterface() {
    if (currentUser) {
        $("authButton").textContent = "My Account";

        $("accountSummary").innerHTML =
            `<b>${escapeHTML(currentProfile?.full_name || currentUser.email)}</b>
            <br>${escapeHTML(currentProfile?.role || "student")}`;

        $("signOutButton").hidden = false;
        $("connectionStatus").textContent = "Connected";
    } else {
        $("authButton").textContent = "Sign in";
        $("accountSummary").textContent =
            "Sign in to access your workspace.";
        $("signOutButton").hidden = true;
    }
}

function updatePermissions() {
    [
        "adminConcernsPanel",
        "adminSupportPanel",
        "adminAnnouncementPanel",
        "adminMeetingPanel",
        "adminSurveyPanel",
        "adminCommitmentPanel"
    ].forEach(id => {
        $(id).hidden = !isAdmin();
    });
}

/* STUDENT CONCERNS */

$("concernForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireLogin()) return;

    const form = new FormData(event.target);

    const { error } = await supabaseClient
        .from("concerns")
        .insert({
            user_id: currentUser.id,
            title: form.get("title").trim(),
            category: form.get("category"),
            priority: form.get("priority"),
            description: form.get("description").trim(),
            allow_contact: form.get("allowContact") === "on",
            status: "Submitted"
        });

    if (error) {
        notify(error.message);
        return;
    }

    event.target.reset();
    notify("Concern submitted successfully.");
    loadConcerns();
});

async function loadConcerns() {
    if (!currentUser) return;

    const { data, error } = await supabaseClient
        .from("concerns")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return console.error(error);

    const mine = data.filter(item =>
        item.user_id === currentUser.id
    );

    $("myConcerns").innerHTML =
        mine.map(concernCard).join("") || "No concerns submitted.";

    if (isAdmin()) {
        $("allConcerns").innerHTML =
            data.map(concernCard).join("") || "No concerns recorded.";
    }

    $("statConcerns").textContent = data.length;

    $("statResolved").textContent =
        data.filter(item => item.status === "Resolved").length;

    $("statUrgent").textContent =
        data.filter(item => item.priority === "Urgent").length;
}

function concernCard(item) {
    return `
        <div class="data-item">
            <h4>${escapeHTML(item.title)}</h4>
            <p>${escapeHTML(item.description)}</p>
            <p>Category: ${escapeHTML(item.category)}</p>
            <p>Priority: ${escapeHTML(item.priority)}</p>
            <p>Status: <span class="status">
                ${escapeHTML(item.status)}
            </span></p>
            <small>${formatDate(item.created_at)}</small>

            ${isAdmin() ? `
                <p>
                <button class="button primary"
                    onclick="updateConcernStatus('${item.id}')">
                    Mark Resolved
                </button>
                </p>
            ` : ""}
        </div>`;
}

async function updateConcernStatus(id) {
    if (!isAdmin()) return;

    const { error } = await supabaseClient
        .from("concerns")
        .update({ status: "Resolved" })
        .eq("id", id);

    if (error) return notify(error.message);

    notify("Concern status updated.");
    loadConcerns();
}

/* STUDENT SUPPORT INITIATIVE */

$("supportForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireLogin()) return;

    const form = new FormData(event.target);

    const { error } = await supabaseClient
        .from("support_requests")
        .insert({
            user_id: currentUser.id,
            support_type: form.get("support_type"),
            description: form.get("description").trim(),
            amount_requested: Number(form.get("amount_requested") || 0),
            status: "Pending"
        });

    if (error) return notify(error.message);

    event.target.reset();
    notify("Support request submitted.");
    loadSupport();
});

async function loadSupport() {
    if (!currentUser) return;

    const { data, error } = await supabaseClient
        .from("support_requests")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return console.error(error);

    $("mySupport").innerHTML = data
        .filter(item => item.user_id === currentUser.id)
        .map(supportCard).join("") || "No support requests submitted.";

    if (isAdmin()) {
        $("allSupport").innerHTML =
            data.map(supportCard).join("") || "No requests recorded.";
    }

    $("statSupport").textContent = data.length;
}

function supportCard(item) {
    return `
        <div class="data-item">
            <h4>${escapeHTML(item.support_type)}</h4>
            <p>${escapeHTML(item.description)}</p>
            <p>Amount requested: UGX
                ${Number(item.amount_requested || 0).toLocaleString("en-UG")}
            </p>
            <p>Status: <span class="status">
                ${escapeHTML(item.status)}
            </span></p>
            <small>${formatDate(item.created_at)}</small>

            ${isAdmin() ? `
                <p>
                <button class="button primary"
                    onclick="updateSupportStatus('${item.id}')">
                    Mark Reviewed
                </button>
                </p>
            ` : ""}
        </div>`;
}

async function updateSupportStatus(id) {
    if (!isAdmin()) return;

    const { error } = await supabaseClient
        .from("support_requests")
        .update({ status: "Reviewed" })
        .eq("id", id);

    if (error) return notify(error.message);

    notify("Support request reviewed.");
    loadSupport();
}

/* ANNOUNCEMENTS */

$("announcementForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin()) return;

    const form = new FormData(event.target);

    const { error } = await supabaseClient
        .from("announcements")
        .insert({
            title: form.get("title").trim(),
            category: form.get("category"),
            body: form.get("body").trim(),
            created_by: currentUser.id,
            published: true
        });

    if (error) return notify(error.message);

    event.target.reset();
    notify("Announcement published.");
    loadAnnouncements();
});

async function loadAnnouncements() {
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient
        .from("announcements")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false });

    if (error) return console.error(error);

    const html = data.map(item => `
        <div class="data-item">
            <h4>${escapeHTML(item.title)}</h4>
            <p>${escapeHTML(item.body)}</p>
            <small>${escapeHTML(item.category)} ·
                ${formatDate(item.created_at)}
            </small>
        </div>
    `).join("") || "No announcements published yet.";

    $("announcementsList").innerHTML = html;
    $("homeAnnouncements").innerHTML = html;
}

/* MEETINGS AND REPRESENTATION */

$("meetingForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin()) return;

    const form = new FormData(event.target);

    const { error } = await supabaseClient
        .from("meetings")
        .insert({
            title: form.get("title").trim(),
            meeting_date: form.get("meeting_date"),
            agenda: form.get("agenda"),
            minutes: form.get("minutes"),
            action_points: form.get("action_points"),
            created_by: currentUser.id
        });

    if (error) return notify(error.message);

    event.target.reset();
    notify("Meeting record saved.");
    loadMeetings();
});

async function loadMeetings() {
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient
        .from("meetings")
        .select("*")
        .order("meeting_date", { ascending: false });

    if (error) return console.error(error);

    $("meetingsList").innerHTML = data.map(item => `
        <div class="data-item">
            <h4>${escapeHTML(item.title)}</h4>
            <p><b>Date:</b> ${formatDate(item.meeting_date)}</p>
            <p><b>Agenda:</b> ${escapeHTML(item.agenda)}</p>
            <p><b>Minutes:</b> ${escapeHTML(item.minutes)}</p>
            <p><b>Action points:</b>
                ${escapeHTML(item.action_points)}
            </p>
        </div>
    `).join("") || "No meeting records available.";
}

/* STUDENT ENGAGEMENT */

$("surveyForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin()) return;

    const form = new FormData(event.target);

    const options = form.get("options")
        .split("\n")
        .map(option => option.trim())
        .filter(Boolean);

    const { error } = await supabaseClient
        .from("surveys")
        .insert({
            title: form.get("title").trim(),
            question: form.get("question").trim(),
            options,
            published: true,
            created_by: currentUser.id
        });

    if (error) return notify(error.message);

    event.target.reset();
    notify("Consultation published.");
    loadSurveys();
});

async function loadSurveys() {
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient
        .from("surveys")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false });

    if (error) return console.error(error);

    $("surveysList").innerHTML = data.map(item => `
        <div class="data-item">
            <h4>${escapeHTML(item.title)}</h4>
            <p>${escapeHTML(item.question)}</p>
        </div>
    `).join("") || "No consultations available yet.";
}

/* PERFORMANCE AND ACCOUNTABILITY */

$("commitmentForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin()) return;

    const form = new FormData(event.target);

    const { error } = await supabaseClient
        .from("commitments")
        .insert({
            title: form.get("title").trim(),
            description: form.get("description").trim(),
            target_date: form.get("target_date") || null,
            status: form.get("status"),
            created_by: currentUser.id
        });

    if (error) return notify(error.message);

    event.target.reset();
    notify("Leadership commitment recorded.");
    loadCommitments();
});

async function loadCommitments() {
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient
        .from("commitments")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return console.error(error);

    $("commitmentsList").innerHTML = data.map(item => `
        <div class="data-item">
            <h4>${escapeHTML(item.title)}</h4>
            <p>${escapeHTML(item.description)}</p>
            <p>Target date: ${formatDate(item.target_date)}</p>
            <p>Status: <span class="status">
                ${escapeHTML(item.status)}
            </span></p>

            ${isAdmin() ? `
                <button class="button primary"
                    onclick="updateCommitment('${item.id}')">
                    Mark Completed
                </button>
            ` : ""}
        </div>
    `).join("") || "No leadership commitments recorded.";
}

async function updateCommitment(id) {
    if (!isAdmin()) return;

    const { error } = await supabaseClient
        .from("commitments")
        .update({ status: "Completed" })
        .eq("id", id);

    if (error) return notify(error.message);

    notify("Commitment marked completed.");
    loadCommitments();
}

/* LOAD DATA */

function loadPublicContent() {
    if (!supabaseClient) return;

    loadAnnouncements();
    loadMeetings();
    loadSurveys();
    loadCommitments();
}

function loadPrivateContent() {
    if (!currentUser || !supabaseClient) return;

    loadConcerns();
    loadSupport();
    loadPublicContent();
}

/* START APPLICATION */

document.addEventListener("DOMContentLoaded", () => {
    updatePermissions();
    initialiseSupabase();
});
