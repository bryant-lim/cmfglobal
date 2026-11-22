# CMF Global Platform Enhancements — Proposal & Implementation Plan

---

## Executive Summary
This document outlines the planned improvements and functional enhancements for the **CMF Global Platform**. The updates focus on elevating the member and customer experience across **CMF Awards**, the **Honorary Members Directory**, **Event Ticketing**, and **Flexible Payment Options**, while streamlining backend administration for the CMF team.

---

## 1. CMF Awards & Membership System

### 1.1 Qualification Criteria & Achievement Statistics
To give applicants clear expectations before applying, each award tier can now display key qualification benchmarks:
* **Minimum Total Income**: Displays as `Minimum [Amount] Total Income to apply` (e.g., *Minimum USD 100,000 Total Income to apply*).
* **Minimum First Year Commission (FYC)**: Displays as `Minimum [Amount] FYC to apply` (e.g., *Minimum USD 30,000 FYC to apply*).
* **Members Awarded This Year**: Displays the achievement count: `[Number] members received IIS award this year`.
* *Note: Any benchmark left blank by the administrator will automatically stay hidden.*

### 1.2 Application Date Windows (Start & End Dates)
* Administrators can set an **Application Start Date** and **End Date** for each award tier (e.g., *Centre of the Club: 1 Jan 2027 – 31 May 2027*).
* **User Experience**: Visitors can always browse and view award information year-round. Once the application window closes (e.g., from 1 June onward), the **"Apply Now"** button is automatically disabled and marked as **"Application Closed"** (*申请已截止*), preventing late submissions.

### 1.3 Photo Gallery Showcase
* Each award can feature a photo gallery showcasing past galas, trophies, and celebration highlights.
* The gallery displays directly in the award details drawer beneath the description in an elegant, responsive grid.

---

## 2. Award Application Experience

### 2.1 Smart Auto-Fill for Logged-In Members
* Returning members will no longer need to re-type their information each year.
* Upon logging in, the form automatically pre-fills:
  * **Personal Information**: First Name, Last Name, Chinese Name, Email, Phone, Country, Gender, T-Shirt Size.
  * **Professional Credentials**: Company Name, Designation, Passport Number, Past Year Income.
  * **Billing Details**: Billing Name, Address, Email, Phone, and Country.
  * **Portrait Photo**: The member's existing portrait on file is automatically retrieved and previewed, so they do not need to upload a photo again unless they wish to update it.

### 2.2 Clear Mandatory Field Guidance & Highlights
* If any required information is missing when navigating through the application:
  * A clear notice at the top specifically names the missing items (e.g., *"Please complete the following mandatory fields: Passport Number, Income Slip"*).
  * The exact inputs are highlighted with a prominent red outline, which automatically clears as soon as the user enters the required details.

### 2.3 Updated Subtitle & Tone
* The application header subtitle is updated to:
  > **"Join the honorary members of insurance professionals. Complete the application below and verify your status."**

### 2.4 Achiever's Poster Photo Guidelines & Sample
* Applied uniformly across both the **Award Application Page** and the **Customer Member Profile Page** (`/dashboard/profile`).
* Clear guidance is added under the portrait upload section:
  > *"Kindly upload the HD half body. Photo will be used for achiever's poster. Limit it to JPG and PNG, max 10MB."*
* A visual sample photo card is displayed directly beneath the instructions to set clear expectations on lighting, posture, and framing (`SAMPLE PORTRAIT REFERENCE`: *Professional business attire, front facing, clear facial features, plain background*).
* System limits are enforced to accept only JPG/PNG files under 10MB with 3:4 aspect ratio cropping.

### 2.5 Configurable T-Shirt Sizes (Backend-Managed)
* Administrators can now configure and expand available T-Shirt sizes directly in the backend (`Global Settings` -> `T-Shirt Sizes`, e.g. `XS, S, M, L, XL, XXL, 3XL, 4XL`).
* The Award Application form dynamically displays the latest sizes configured by the admin team, allowing new sizes to be added at any time.

### 2.6 Standardized Country Naming for Greater China
* In all country selection dropdowns across the platform (award applications, checkout, and member profiles), country naming is standardized to:
  * **Hong Kong, China**
  * **Taiwan, China**
  * **Macao, China**
* Both online and offline payment logic seamlessly recognize these standardized country selections.

---

## 3. CMF Honorary Members Directory

### 3.1 Page & Navigation Renaming
* The directory page and top navigation are renamed:
  * **English**: **CMF Honorary Members**
  * **Chinese**: **CMF 荣誉会员**

### 3.2 Clear Name Formatting
* Member cards will cleanly separate English and Chinese names:
  * **Top line**: Full English name in bold uppercase.
  * **Second line**: Chinese name on its own line beneath (any empty values or placeholder dashes like `"-"` are removed).

### 3.3 Uniform & Standardized Photo Display
* Standardized photo containers across all cards ensure photos and avatar placeholders maintain identical proportions and never stretch or compress, regardless of whether a member holds one badge or multiple badges.

### 3.4 Active vs. Expired Membership Badges
* **Active Members (Renewed)**: Displayed with their current year badge in CMF signature brand red (e.g., `2026 · HONOR INSURANCE STAR (HIS)`).
* **Past Members (Not Yet Renewed)**: If a member has not renewed in 2026, their most recent award is displayed with its historical year in a sophisticated **light-grey badge** (e.g., `2025 · HONOR INSURANCE STAR (HIS)`), giving them recognition while encouraging renewal.

### 3.5 Priority Sorting & Year Filtering
* **Active Members First**: Members holding active memberships are automatically sorted to the front of the directory.
* **Year Filter Dropdown**: Visitors can filter members by year (e.g., *All Years, 2026, 2025...*) to see achievers from specific years.

---

## 4. Event Ticketing & Reporting

### 4.1 Attendee Verification Data & Comprehensive Export (Passport, T-Shirt, Membership)
* Each attendee registered under an event ticket requires a mandatory **Passport Number** (auto-filled for Attendee 1 if logged in).
* **Enhanced CSV Export & Portal Display**:
  * In the **Event Attendees** reporting portal and the exported CSV (`attendees_report.csv`), the following attendee data will now be included:
    * **Passport Number** (for event identity and entry verification)
    * **T-Shirt Size** (mapped from the attendee's profile for on-site merchandise/uniform distribution)
    * **Active Membership Status** (identifies which CMF Award/Membership tier the attendee currently holds)

### 4.2 Automatic Gender Detection
* Selecting **Mr** automatically sets the attendee's gender to **Male**, and selecting **Ms / Mrs** sets it to **Female**, saving time during group checkouts.

### 4.3 Rich Media & Image Display in Event Descriptions
* Event descriptions now support full Markdown images and formatting. Images added through the administrator dashboard will render seamlessly as high-quality visuals on the website instead of displaying raw web addresses.

### 4.4 Searchable Country & Synced Phone Code in Ticket Checkout
* In the Ticket Purchase checkout drawer, the standard country select is upgraded to the **Searchable Country Dropdown** (matching the Award application experience).
* The phone number input is upgraded to the **Phone Input with Country Code Selector**, automatically syncing the international dialing code with the selected billing country.

---

## 5. Payments, Notifications & Administration

### 5.1 Offline Payment Option (Alipay / WeChat Pay)
* Applies to **both Event Ticket Purchases and Membership/Award Applications**.
* For customers selecting billing countries in Greater China (**China, Hong Kong, Taiwan, or Macao**), an additional payment option is presented:
  * **Online Payment (Credit Card / HitPay)** *(Default)*
  * **Offline Payment (Alipay / WeChat Pay)**
* **Admin Tax Exclusion**: When Offline Payment is selected, the administrative tax is **excluded** from the total payable calculation (Total = Subtotal; Admin Tax = 0). Online payments via HitPay continue to calculate admin tax as usual.
* **Offline Checkout Experience**:
  * The order (ticket or membership) is recorded in the system with status **"Pending"** and total amount reflecting the tax-free subtotal.
  * No ticket confirmation or membership activation email is sent immediately.
  * The customer is directed to a dedicated confirmation page:
    > *"Your purchase has been submitted. Please contact CMF Person-In-Charge for the payment arrangement."*
    * **Rita**: Email: `514766848@qq.com` | Mobile: `+86 18311461741`
    * **Grace**: Email: `cmf.internationalmarketing@gmail.com` | Mobile: `+6012-9777148`
    * Order Reference Number displayed for verification.

### 5.2 Controlled Fulfillment upon Admin Confirmation
* When the CMF administrator verifies offline payment and changes the order status to **"Paid"** in the backend management console:
  * **For Event Tickets**: Tickets and unique reference codes are generated, and the official ticket confirmation email is sent to the customer.
  * **For Membership Subscriptions**: The membership/award record is activated, validity dates are started, and the credentials/welcome email is dispatched to the member.

### 5.3 Instant Admin Order Notifications
* For every new order created (both membership subscriptions and event tickets, online and offline):
  * An automated notification email is immediately dispatched to recipient email addresses configured in **Global Settings** (`orderNotificationEmails`, comma- or newline-separated).
  * If left unconfigured, it defaults securely to:
    * `cmf.internationalmarketing@gmail.com`
    * `514766848@qq.com`
  * Contains buyer details, items purchased, reference number, amount, payment method, and country.

### 5.4 Profile Edit Window Restriction
* Administrators can set a **Profile Edit Window** via `profileEditStartDate` and `profileEditEndDate` in **Global Settings** (e.g., 1 Dec to 31 Dec).
* **Customer Dashboard Enforcement**:
  * Within the window: Members can edit their details (name, phone, company, designation, income, T-shirt size, portrait photo).
  * Outside the window: All input fields and portrait cropper are automatically disabled and greyed out. A clear notice is displayed:
    > *"Profile editing is currently closed. If you need to update your information, please contact our Person-In-Charge: Rita (514766848@qq.com / +86 18311461741) or Grace (cmf.internationalmarketing@gmail.com / +6012-9777148)."*
  * Backend API (`PUT /api/profiles/update-me`) strictly verifies the active window and rejects unauthorized modification attempts outside the window.

### 5.5 Profile Change Audit Logging & Filterable Reporting
* **Automated Audit Logging**:
  * Every modification made to member profiles (First Name, Last Name, Chinese Name, Phone Number, Country, Company Name, Designation, Annual Income, Gender, T-Shirt Size, Portrait Photo) is automatically recorded in the `profile_audit_logs` collection.
  * Captures: `Date & Time`, `Member Name`, `Member ID`, `Member Email`, `Field Changed`, `Previous Value`, and `New Value`.
* **Admin Reporting Portal**:
  * Added a dedicated **"Profile Audit Logs"** tab under the Admin Reporting Portal (`/reporting-portal/reporting`).
  * Features real-time search across member names, emails, IDs, and values.
  * Includes a **Field Filter Dropdown** to isolate specific changes (e.g., *Portrait Photo*, *Company Name*, *Phone Number*, etc.).
  * Date range filter support (`startDate` & `endDate`).
  * One-click **Export CSV** (`profile_audit_logs.csv`) with tab-delimited formatting to preserve leading zeros and formatting in Excel/Numbers.

---

## Summary of Deliverables

| Module | Core Benefit to Customer / CMF |
| :--- | :--- |
| **Awards Benchmarks** | Transparent eligibility requirements (Income, FYC, award count). |
| **Application Window** | Automated application start and closing dates. |
| **Award Gallery** | Rich visual showcase for each award tier. |
| **Form Auto-Fill & Alerts** | Effortless application for returning members; zero guesswork on missing fields. |
| **Poster Photo Sample** | Clear quality expectation for achiever's portraits. |
| **Honorary Members** | Refined naming, standardized cards, and active/expired badge distinction. |
| **Directory Year Filter** | Historical member search by achievement year. |
| **Passport Data** | Complete attendee tracking for immigration/event verification and CSV export. |
| **Offline Greater China Pay** | Convenient Alipay/WeChat Pay arrangement with direct PIC support. |
| **Admin Alerts & Workflows**| Real-time alerts for incoming orders; controlled ticket dispatch upon verified payment. |
| **Custom Alert Recipients** | Configurable order notification recipient list in Global Settings. |
| **Profile Edit Windows** | Controlled member edit timeframe with automated grey-out and PIC guidance. |
| **Profile Audit Trail** | Filterable audit log table in Admin Portal tracking all member profile updates. |
