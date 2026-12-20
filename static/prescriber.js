"use strict";

const $ = id => document.getElementById(id);

const asList = value => Array.isArray(value)
    ? value.map(String)
    : String(value ?? "")
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);

const number = value =>
    value === "" || value == null ? NaN : Number(value);


// Normalize patient data from Flask

const normalize = p => ({
    ...p,

    name: String(p.name || "Unnamed patient"),
    age: number(p.age),
    gender: String(p.gender || "").toLowerCase(),
    severity: number(p.severity),

    records: asList(p.records),

    medicineHistory: asList(
        p.medicineHistory ?? p.history
    ),

    familyHistory: p.familyHistory ?? p.family ?? "",

    allergies: p.allergies ?? "",

    bloodType: p.bloodType ?? p.bloodtype ?? "",

    healthData: Array.isArray(p.healthData)
        ? p.healthData.map(number)
        : [],

    appointments: Array.isArray(p.appointments)
        ? p.appointments
        : []
});

let patients = JSON.parse(
    $("patient-data").textContent || "[]"
).map(normalize);

let currentPatient = null;

const appointmentCache = new Map();

const pages = {
    "home-page": "Dashboard",
    "add-patient-page": "Add patient",
    "search-page": "Patient search",
    "analytics-page": "Analytics",
    "patient-profile-page": "Patient profile"
};


// Severity classification

const severityType = n =>
    n >= 8 && n <= 10 ? "critical" :
    n >= 4 && n < 8 ? "moderate" :
    n >= 1 && n < 4 ? "stable" :
    "unknown";

const severityLabel = n =>
    Number.isFinite(n) && severityType(n) !== "unknown"
        ? String(n) + " / 10"
        : "Not recorded";


const show = (element, visible) => {
    element.hidden = !visible;
};


// Create HTML elements safely

function el(tag, text, cls) {

    const node = document.createElement(tag);

    if (text != null) {
        node.textContent = text;
    }

    if (cls) {
        node.className = cls;
    }

    return node;
}


// Sidebar navigation

function navigate(page, updateHash = true) {

    if (
        !pages[page] ||
        (
            page === "patient-profile-page" &&
            !currentPatient
        )
    ) {
        page = "home-page";
    }

    if (
        updateHash &&
        page !== "patient-profile-page"
    ) {

        const target = "#" + page;

        if (location.hash !== target) {
            history.pushState(null, "", target);
        }
    }

    document.querySelectorAll(".page").forEach(section => {

        section.classList.toggle(
            "active-page",
            section.id === page
        );

    });

    document.querySelectorAll(".nav-link").forEach(link => {

        if (link.hash === "#" + page) {

            link.setAttribute("aria-current", "page");

        } else {

            link.removeAttribute("aria-current");

        }

    });

    $("page-name").textContent = pages[page];

    if (page === "home-page") {
        renderDashboard();
    }

    if (page === "search-page") {
        renderSearch();
    }

    if (page === "analytics-page") {
        renderAnalytics();
    }

    window.scrollTo(0, 0);
}


// Patient record row

function patientRow(patient) {

    const button = el(
        "button",
        null,
        "patient-row"
    );

    button.type = "button";

    const info = el("span");

    info.append(
        el("strong", patient.name)
    );

    const demographics = [

        Number.isFinite(patient.age)
            ? patient.age + " years"
            : null,

        patient.gender || null,

        patient.bloodType || null

    ].filter(Boolean).join(" · ");

    info.append(
        el(
            "small",
            demographics || "No demographic details"
        )
    );

    button.append(
        info,

        el(
            "span",
            severityLabel(patient.severity),
            "severity-badge " +
            severityType(patient.severity)
        )
    );

    button.addEventListener("click", () => {

        showPatientProfile(patient);

    });

    return button;
}


// Dashboard

function renderDashboard() {

    const valid = patients.filter(
        p => severityType(p.severity) !== "unknown"
    );

    $("total-patients").textContent =
        patients.length;

    $("critical-cases").textContent =
        valid.filter(
            p => severityType(p.severity) === "critical"
        ).length;

    $("average-health-score").textContent =
        valid.length

            ? (
                valid.reduce(
                    (sum, p) => sum + p.severity,
                    0
                ) / valid.length
            ).toFixed(1)

            : "—";


    // Patient severity categories

    for (
        const group of ["critical", "moderate", "stable"]
    ) {

        const list = $(group + "-patient-list");

        const groupPatients = patients.filter(
            p => severityType(p.severity) === group
        );

        $(group + "-count").textContent =
            groupPatients.length;

        list.replaceChildren();

        if (!groupPatients.length) {

            list.append(
                el(
                    "li",
                    "No records in this category.",
                    "empty-row"
                )
            );

        } else {

            groupPatients.forEach(patient => {

                const li = el("li");

                li.append(patientRow(patient));

                list.append(li);
            });

        }
    }

    show(
        $("dashboard-empty"),
        patients.length === 0
    );
}


// Search and filter patients

function renderSearch() {

    const query = $("search-input")
        .value.trim().toLowerCase();

    const filter = $("severity-filter").value;

    const results = patients.filter(p =>

        (
            filter === "all" ||
            severityType(p.severity) === filter
        )

        &&

        [
            p.name,
            ...p.records,
            ...p.medicineHistory

        ].some(s => s.toLowerCase().includes(query))

    );

    $("results-count").textContent =
        results.length +
        (
            results.length === 1
                ? " patient"
                : " patients"
        );

    $("search-results").replaceChildren();

    if (!results.length) {

        const empty = el(
            "div",
            null,
            "empty-state"
        );

        empty.append(

            el(
                "h3",
                patients.length
                    ? "No matching patients"
                    : "No patient records yet"
            ),

            el(
                "p",
                patients.length
                    ? "Try another search or severity filter."
                    : "Add a fictional patient to begin."
            )

        );

        $("search-results").append(empty);

    } else {

        results.forEach(p => {

            $("search-results").append(
                patientRow(p)
            );

        });

    }
}


// Render lists safely

function renderList(target, values, empty) {

    target.replaceChildren();

    (values.length ? values : [empty])
        .forEach(value => {

            target.append(
                el("li", value)
            );

        });

}


// Patient profile

function showPatientProfile(patient) {

    currentPatient = patient;

    $("patient-name").textContent =
        patient.name;

    $("patient-details").textContent = [

        Number.isFinite(patient.age)

            ? "Age: " + patient.age

            : "Age: not recorded",

        "Gender: " +
        (patient.gender || "not recorded"),

        "Blood type: " +
        (patient.bloodType || "not recorded")

    ].join("  ·  ");

    $("patient-severity-indicator").textContent =
        "Severity: " +
        severityLabel(patient.severity);

    $("patient-severity-indicator").className =
        "severity-badge " +
        severityType(patient.severity);


    // Medical records

    renderList(

        $("patient-records"),

        patient.records,

        "No records provided."

    );


    // Medication history

    renderList(

        $("patient-medicine-history"),

        patient.medicineHistory,

        "No medication history provided."

    );


    // Family history

    $("patient-family-history").textContent =
        patient.familyHistory || "Not recorded.";


    // Allergies

    $("patient-allergies").textContent =
        patient.allergies || "Not recorded.";


    // Recorded health trends

    const trends = patient.healthData.filter(
        Number.isFinite
    );

    if (trends.length) {

        drawBars(

            "health-chart",

            trends.map(
                (value, index) => [
                    "Entry " + (index + 1),
                    value
                ]
            ),

            100,

            "Recorded health scores"

        );

    } else {

        $("health-chart").replaceChildren(

            el(
                "p",
                "No longitudinal health data has been recorded."
            )

        );

    }

    renderAppointments();

    $("appointment-status").textContent = "";

    $("appointment-form").reset();

    navigate("patient-profile-page");
}


// Appointment management

function renderAppointments() {

    if (!currentPatient) {
        return;
    }

    const appointments =

        appointmentCache.get(
            String(currentPatient.id)
        )

        || currentPatient.appointments;

    renderList(

        $("patient-appointments"),

        appointments.map(
            a => a.date + " at " + a.time
        ),

        "No appointments scheduled."

    );
}


$("appointment-form").addEventListener(

    "submit",

    event => {

        event.preventDefault();

        if (!currentPatient) {
            return;
        }

        const date =
            $("appointment-date").value;

        const time =
            $("appointment-time").value;

        if (!date || !time) {
            return;
        }

        const key = String(currentPatient.id);

        const appointments =

            appointmentCache.get(key)

            || [...currentPatient.appointments];

        if (
            !appointments.some(
                a => a.date === date &&
                     a.time === time
            )
        ) {

            appointments.push({
                date,
                time
            });

        }

        appointmentCache.set(
            key,
            appointments
        );

        renderAppointments();

        $("appointment-form").reset();

        $("appointment-status").textContent =
            "Appointment added for this session.";

    }

);


// Analytics chart renderer

function drawBars(

    id,

    entries,

    maximum,

    caption = "Number of patients"

) {

    const root = $(id);

    root.replaceChildren(

        el("p", caption, "chart-caption")

    );

    const max = Math.max(

        1,

        maximum ??
        Math.max(
            0,
            ...entries.map(pair => pair[1])
        )

    );

    entries.forEach(([label, value, color]) => {

        const row = el(
            "div",
            null,
            "bar-row"
        );

        const track = el(
            "div",
            null,
            "bar-track"
        );

        const fill = el(
            "div",
            null,
            "bar-fill"
        );

        fill.style.width =

            Math.max(
                0,
                Math.min(
                    100,
                    value / max * 100
                )
            ) + "%";

        if (color) {

            fill.style.backgroundColor = color;

        }

        track.setAttribute(
            "aria-hidden",
            "true"
        );

        track.append(fill);

        row.append(

            el("span", label),

            track,

            el(
                "span",
                String(value),
                "bar-value"
            )

        );

        root.append(row);
    });

}


// Analytics dashboard

function renderAnalytics() {

    show(
        $("analytics-empty"),
        patients.length === 0
    );

    show(
        $("analytics-charts"),
        patients.length > 0
    );

    if (!patients.length) {
        return;
    }

    const count = fn =>
        patients.filter(fn).length;


    // Age distribution

    drawBars(

        "age-distribution-chart",

        [

            [
                "0–20",
                count(p => p.age >= 0 && p.age <= 20)
            ],

            [
                "21–40",
                count(p => p.age >= 21 && p.age <= 40)
            ],

            [
                "41–60",
                count(p => p.age >= 41 && p.age <= 60)
            ],

            [
                "61+",
                count(p => p.age >= 61)
            ],

            [
                "Unknown",
                count(
                    p => !Number.isFinite(p.age) ||
                         p.age < 0
                )
            ]

        ],

        patients.length

    );


    // Severity distribution

    drawBars(

        "severity-distribution-chart",

        [

            [
                "Critical",
                count(
                    p => severityType(p.severity) === "critical"
                ),
                "#af5757"
            ],

            [
                "Moderate",
                count(
                    p => severityType(p.severity) === "moderate"
                ),
                "#bd8b42"
            ],

            [
                "Stable",
                count(
                    p => severityType(p.severity) === "stable"
                ),
                "#44846a"
            ],

            [
                "Unknown",
                count(
                    p => severityType(p.severity) === "unknown"
                ),
                "#9aa8ae"
            ]

        ],

        patients.length

    );


    // Gender distribution

    drawBars(

        "gender-distribution-chart",

        [

            [
                "Male",
                count(p => p.gender === "male")
            ],

            [
                "Female",
                count(p => p.gender === "female")
            ],

            [
                "Other",
                count(p => p.gender === "other")
            ],

            [
                "Unknown",
                count(p =>

                    !["male", "female", "other"]
                        .includes(p.gender)

                )
            ]

        ],

        patients.length

    );


    // Blood type distribution

    const bloodTypes = [

        "A+", "A-",
        "B+", "B-",
        "AB+", "AB-",
        "O+", "O-"

    ];

    drawBars(

        "blood-type-distribution-chart",

        [

            ...bloodTypes.map(t => [

                t,

                count(p => p.bloodType === t)

            ]),

            [

                "Unknown",

                count(
                    p => !bloodTypes.includes(p.bloodType)
                )

            ]

        ],

        patients.length

    );

}


// Refresh saved patient records

async function refreshPatients() {

    const response = await fetch(

        location.pathname,

        {
            cache: "no-store",
            credentials: "same-origin"
        }

    );

    if (!response.ok) {

        throw Error("Refresh failed");

    }

    const documentResponse = new DOMParser()
        .parseFromString(

            await response.text(),

            "text/html"

        );

    const data =
        documentResponse.getElementById("patient-data");

    if (!data) {

        throw Error("Session expired");

    }

    patients = JSON.parse(
        data.textContent
    ).map(normalize);

    renderDashboard();

    renderSearch();
}


// Form feedback

function notice(text, error = false) {

    $("add-notice").textContent = text;

    $("add-notice").classList.toggle(
        "error",
        error
    );

    show(
        $("add-notice"),
        true
    );
}


// Create patient through Flask backend

$("add-patient-form").addEventListener(

    "submit",

    async event => {

        event.preventDefault();

        const form = event.currentTarget;

        const submit = $("add-submit");

        submit.disabled = true;

        submit.textContent = "Creating...";

        show($("invite-panel"), false);

        show($("add-notice"), false);


        try {

            const response = await fetch(

                form.action,

                {

                    method: "POST",

                    body: new FormData(form),

                    credentials: "same-origin"

                }

            );

            if (!response.ok) {

                throw Error(

                    "Server returned " +
                    response.status + "."

                );

            }

            const raw = (
                await response.text()
            ).trim();

            const url = new URL(
                raw,
                location.origin
            );

            if (

                url.origin !== location.origin ||

                !url.pathname.startsWith("/patient/new/")

            ) {

                throw Error(

                    "The server returned an unexpected registration link."

                );

            }

            $("invite-link").value = url.href;

            $("invite-status").textContent = "";

            show(
                $("invite-panel"),
                true
            );

            notice(
                "Patient created successfully."
            );

            form.reset();


            try {

                await refreshPatients();

            } catch {

                notice(

                    "Patient created. Refresh the page to update your patient list; copy the invitation first."

                );

            }

            $("invite-panel").scrollIntoView({

                block: "nearest"

            });

        } catch (error) {

            notice(

                "Unable to confirm patient creation. " +

                error.message +

                " Check your dashboard before retrying.",

                true

            );

        } finally {

            submit.disabled = false;

            submit.textContent = "Create patient";

        }

    }

);


// Copy patient registration link

$("copy-invite").addEventListener(

    "click",

    async () => {

        const input = $("invite-link");

        try {

            await navigator.clipboard.writeText(
                input.value
            );

            $("invite-status").textContent =
                "Link copied.";

        } catch {

            input.select();

            $("invite-status").textContent =
                "Select and copy the link manually.";

        }

    }

);


// Navigation event listeners

document.querySelectorAll(

    ".nav-link, [data-page], .brand"

).forEach(link => {

    link.addEventListener(

        "click",

        event => {

            event.preventDefault();

            navigate(

                link.dataset.page ||

                link.hash.slice(1)

            );

        }

    );

});


// Browser navigation

window.addEventListener(

    "popstate",

    () => navigate(

        location.hash.slice(1),

        false

    )

);

window.addEventListener(

    "hashchange",

    () => navigate(

        location.hash.slice(1),

        false

    )

);


// Search event listeners

$("search-input").addEventListener(

    "input",

    renderSearch

);

$("severity-filter").addEventListener(

    "change",

    renderSearch

);


// Back to dashboard

$("back-btn").addEventListener(

    "click",

    () => navigate("home-page")

);


// Initialize the application

navigate(

    location.hash.slice(1) || "home-page",

    false

);
