# SPEC.md
# Personal Food & Nutrition Tracker

Version: 1.0
Status: Approved for Implementation Planning
Platform: Mobile-First Progressive Web App
Primary Device: Apple iPhone
Development Environment: Google Antigravity
Architecture: Local-First, Offline-Capable
Design Theme: Minimalist Maritime

---

# 1. PROJECT OVERVIEW

## 1.1 Purpose

Build a lightweight Progressive Web App (PWA) for recording
food consumption, monitoring nutritional intake, and
identifying eating patterns.

The application shall emphasize:

1. Fast food entry
2. Minimal interaction
3. Accurate nutritional records
4. Reuse of previously entered information
5. Offline operation
6. User ownership of data
7. Simple, unobtrusive presentation

## 1.2 Design Philosophy

Track what matters. Ignore what doesn't.

The system provides nutritional awareness, not dieting
enforcement.

The application shall not:

- Assign moral judgments to food choices.
- Introduce unsolicited dietary advice.
- Require weight-loss goals.
- Require subscriptions.
- Require cloud accounts.
- Depend on paid AI services.

## 1.3 Primary User

The initial application supports one user.

User characteristics:

- Uses an iPhone.
- Technically proficient.
- Prefers minimalist interfaces.
- Values automation and efficiency.
- Wants to understand nutritional intake.
- Frequently consumes familiar foods.
- Does not necessarily follow conventional meal schedules.

---

# 2. RELEASE MANAGEMENT

## 2.1 Release Definitions

Implementation priorities and planned releases are separate.

V1.0:
Core food tracking and nutritional reporting.

V1.1:
Convenience features and enhanced reporting.

V1.2:
Advanced food identification.

Future:
Cloud integration, nutritional goals, and AI.

Priority definitions:

P0 = Mandatory for V1.0
P1 = Important enhancement, not required for V1.0
P2 = Optional future enhancement

Features assigned to later releases must not be implemented
in V1.0 without explicit authorization.

## 2.2 Version 1.0 Scope Freeze

V1.0 must include:

- Text-based food entry
- Deterministic natural-language parsing
- Manual nutritional information entry
- Personal food library
- Favorites
- Saved meals
- Context-aware food search
- Precise and everyday portions
- Smart entry confirmation
- Nutritional calculations
- Daily nutritional summaries
- Weekly and monthly summaries
- Chronological food history
- JSON backup and restoration
- CSV export
- Local persistent storage
- Offline operation
- PWA installation
- Minimalist maritime interface

All other features are deferred.

---

# 3. FOOD ENTRY

## FR-001: Hybrid Food Entry

Priority: P0

The application shall support:

1. Natural-language text entry
2. Selection from saved foods
3. Selection from favorites
4. Reuse of saved meals
5. Manual creation of food records

Example input:

Lunch:
1 La Banderita 12-inch flour tortilla
0.5 oz mortadella
3 oz red butter lettuce

The application shall:

1. Parse the description.
2. Identify individual foods.
3. Identify quantities and units.
4. Search the personal food library.
5. Match previously verified records.
6. Identify missing information.
7. Request confirmation when required.
8. Calculate nutrition.
9. Save the entry.

The original text must be preserved.

## FR-002: Deterministic Text Parsing

Priority: P0

V1.0 shall use deterministic parsing.

Recognized patterns shall include:

- 1 tortilla
- 0.5 oz mortadella
- 3 oz lettuce
- 2 slices cheese
- 1 handful almonds
- half a package
- 1.5 cups rice

Requirements:

- Support decimal quantities.
- Support common fractions.
- Recognize measurement abbreviations.
- Recognize saved food names and aliases.
- Support multiple foods in one entry.
- Support multiline descriptions.
- Allow manual correction.

Error handling:

When parsing fails:

- Preserve the original description.
- Identify the unresolved portion.
- Request user clarification.
- Never invent quantities.
- Never invent nutritional values.

No LLM, paid API, or internet connection is required.

---

# 4. PERSONAL FOOD LIBRARY

## FR-003: Food Records

Priority: P0

Each food record shall contain:

- Food ID
- Food Name
- Brand
- Description
- Serving Size
- Serving Unit
- Serving Weight, when known
- Nutritional Information
- Nutritional Data Source
- Verification Status
- Creation Timestamp
- Last Modified Timestamp

### Nutritional Data

Store all available nutritional information.

Primary nutrients:

- Calories
- Protein
- Carbohydrates
- Fat
- Fiber
- Sodium

Additional nutrients may include:

- Total sugar
- Added sugar
- Saturated fat
- Trans fat
- Cholesterol
- Potassium
- Calcium
- Iron
- Vitamins
- Other micronutrients

The data model must support additional nutrients without
requiring database redesign.

### Data Integrity

- Missing values must not be interpreted as zero.
- Original measurement units must be preserved.
- Equivalent units may be calculated when reliable.
- User corrections override imported values.
- Verification status must be explicitly stored.

## FR-004: Favorites

Priority: P0

Users may designate foods as favorites.

Favorites shall:

- Appear prominently during food entry.
- Support frequently used portions.
- Allow quick logging.
- Remain editable.
- Support manual ordering.

## FR-005: Saved Meals

Priority: P0

Users may group foods into reusable meals.

Example:

Meal: Mortadella Lettuce Wrap

Ingredients:
- 1 La Banderita flour tortilla
- 0.5 oz mortadella
- 3 oz red butter lettuce

Requirements:

- Save ingredient quantities.
- Recalculate nutrition when creating new instances.
- Allow ingredient modification.
- Allow one-action meal logging.
- Preserve previously logged meal history.

Updating a saved meal must not modify past food logs.

---

# 5. PORTION MANAGEMENT

## FR-006: Hybrid Portion Measurements

Priority: P0

Support precise measurements:

- Grams
- Ounces
- Milliliters
- Fluid ounces
- Cups
- Tablespoons
- Teaspoons
- Pieces
- Package servings

Support everyday descriptions:

- Handful
- Slice
- Bowl
- Small serving
- Medium serving
- Large serving
- Half package
- Whole package

## FR-007: Custom Portions

Priority: P0

Users must be able to define food-specific portions.

Example:

Food: Almonds
Custom Portion: My handful
Equivalent Weight: 1 oz
Source: User-defined

Once configured, the portion may be reused.

### Conversion Rules

- Convert compatible measurement units.
- Do not assume identical density for different foods.
- Do not invent serving weights.
- Use food-specific conversions when available.
- Preserve approximate quantity indicators.

### Missing Conversion Data

If reliable conversion information is unavailable:

1. Preserve the portion description.
2. Mark the quantity as unconverted.
3. Allow the user to supply an equivalent amount.
4. Leave affected nutritional values incomplete.

The entry may still be saved.

---

# 6. NUTRITIONAL CALCULATIONS

## FR-008: Nutritional Totals

Priority: P0

Calculate totals for:

- Individual food entries
- Saved meals
- Daily consumption
- Weekly consumption
- Monthly consumption

Preserve appropriate units.

Calculation requirements:

- Use actual consumed quantities.
- Scale nutrients proportionally.
- Track estimated versus verified values.
- Do not silently replace missing nutrients with zero.
- Prevent invalid calculations from appearing valid.

When a nutrient is missing for one or more entries,
the affected total must be labeled incomplete.

## FR-009: Historical Nutritional Integrity

Priority: P0
Classification: CRITICAL

Every logged food entry must retain a nutritional snapshot.

The snapshot shall contain:

- Food ID
- Food Name at Time of Logging
- Brand at Time of Logging
- Consumed Quantity
- Consumed Unit
- Normalized Quantity, when available
- Nutritional Values at Time of Logging
- Nutritional Source
- Verification Status
- Consumption Timestamp

Rules:

1. Food library changes must not alter historical entries.
2. Updated product nutrition applies only to future entries.
3. Historical records change only through explicit user editing.
4. Nutritional snapshots survive backup and restoration.
5. Saved-meal modifications do not alter previous meal records.

Historical data is immutable unless explicitly edited.

---

# 7. MEAL ORGANIZATION

## FR-010: Hybrid Meal Classification

Priority: P0

Every food entry receives a timestamp.

Optional categories:

- Breakfast
- Lunch
- Dinner
- Snack
- Uncategorized

Do not assign categories based solely on time.

### User Eating Pattern

The application must accommodate:

- A morning meal
- Afternoon grazing or snacking
- An evening meal

There is no requirement to log three conventional meals.

### Display Modes

Support:

1. Chronological display
2. Grouped-by-meal display

Default: Chronological.

---

# 8. DAILY LOGGING STATUS

## FR-011: Logging Completeness

Priority: P0

Distinguish nutritional intake from logging completeness.

Daily statuses:

- Unlogged
- Partially Logged
- Complete

### Status Rules

Unlogged:
No consumption entries recorded.

Partially Logged:
One or more entries recorded.
User has not marked the day complete.

Complete:
User explicitly marks the day complete.

Do not infer completeness from meal count or timing.

### Reporting Rules

- Unlogged days are excluded from nutritional averages.
- Completed days are eligible for completed-day averages.
- Partial days may be presented separately.
- Reports identify the number of included days.
- Incomplete nutrient values remain distinguishable.

A day without entries is not automatically a fasting day.

---

# 9. SMART CONFIRMATION

## FR-012: Entry Verification

Priority: P0

Require confirmation when:

- Food is new.
- Food matching is ambiguous.
- Nutritional data is incomplete.
- Portion conversion is uncertain.
- Quantity appears unusual.
- Data conflicts with a saved record.

Previously verified foods with recognized portions
may be saved immediately.

### Undo

After saving:

- Display confirmation.
- Offer Undo.
- Permit editing.
- Prevent accidental repeated submissions.

### Duplicate Prevention

Each logical save operation uses a unique transaction ID.

The application must:

- Prevent repeated taps from duplicating transactions.
- Permit intentional identical entries.
- Make Undo target only the relevant transaction.
- Preserve database consistency.

---

# 10. CONTEXT-AWARE SEARCH

## FR-013: Search Prioritization

Priority: P0

Search order:

1. Exact personal-library matches
2. Verified foods
3. Favorites
4. Frequently consumed foods
5. Recently consumed foods
6. Saved meals containing matching ingredients

External database results are reserved for later releases.

### Search Behavior

- Case-insensitive matching
- Partial-name matching
- Brand matching
- Autocomplete
- Recently used suggestions
- Previously combined food suggestions

Example:

Searching for "Mortadella" may suggest:

- Mortadella
- Mortadella Lettuce Wrap
- La Banderita Tortilla
- Red Butter Lettuce

Suggestions must never be automatically logged.

### Privacy

Context-aware suggestions use local data only.

No external AI service is required.

---

# 11. USER INTERFACE

## UI-001: Minimalist Maritime Theme

Priority: P0

### Color Palette

Primary:
Ocean Blue: #1565A0

Secondary:
Sea Green: #21867A

Background:
White: #FFFFFF

Accents:
Pale Blue: #EAF4F8
Seafoam: #E5F3EF

Text:
Dark Navy: #17324D

Neutral:
Light Gray: #F5F7F8

### Appearance

- Clean white background
- Native system fonts
- Minimal decoration
- Simple navigation
- Clear typography
- Large touch targets
- Subtle separators
- Minimal cards
- No unnecessary animations

Support light and dark modes.

Maintain readable contrast.

## UI-002: Progressive Disclosure

Priority: P0

The dashboard initially displays:

1. Current date
2. Calories logged today
3. Chronological food entries
4. Prominent Quick Add button

### Expandable Nutrition Section

Show:

- Calories
- Protein
- Carbohydrates
- Fat
- Fiber
- Sodium

Expanded nutrient details are available on demand.

Preserve the user's preferred expanded/collapsed state.

## UI-003: Navigation

Primary navigation:

- Today
- History
- Foods
- Reports
- Settings

Quick Add must remain readily accessible.

## UI-004: Accessibility

Requirements:

- Responsive at narrow phone widths
- Standard body text approximately 16px minimum
- Support system text scaling
- Keyboard accessibility
- Accessible control labels
- Adequate color contrast
- No reliance on color alone
- No horizontal page scrolling

---

# 12. REPORTING

## FR-014: Daily Summaries

Priority: P0

Display:

- Daily food entries
- Total calories
- Total primary nutrients
- Logging completeness status
- Missing nutritional information indicators

## FR-015: Weekly and Monthly Summaries

Priority: P0

Display:

- Nutritional totals
- Average daily intake
- Number of logged days
- Number of completed days
- Number of partial days

### Average Calculation Rules

Provide averages based on explicitly identified populations.

Default nutritional averages use completed days with
sufficient nutrient data.

Partial days may be summarized separately.

Never silently treat missing values as zero.

## FR-016: CSV Export

Priority: P0

Support Excel-compatible CSV exports containing:

- Entry ID
- Date
- Time
- Meal Category
- Food Name
- Brand
- Quantity
- Unit
- Calories
- Protein
- Carbohydrates
- Fat
- Fiber
- Sodium
- Verification Status
- Completeness Indicators
- Archived Status

Requirements:

- Date-range selection
- Optional inclusion of archived records
- Safe CSV text escaping
- Preservation of decimal precision
- Column headers

---

# 13. DATA STORAGE

## FR-017: Local-First Database

Priority: P0

Use IndexedDB as the primary persistent data store.

The application must function without internet connectivity
after initial installation.

Requirements:

- Immediate local saving
- Offline food entry
- Offline reporting
- Offline food search
- Offline history access
- Database schema versioning
- Transactional writes
- Migration support

No cloud database is required.

## FR-018: Data Retention

Priority: P0

Retain food history indefinitely unless explicitly deleted.

Never automatically delete old records.

### Archiving

Priority: P1
Release: V1.1

Use logical archiving.

Archived records remain in the primary data store
with an archive-status field.

Requirements:

- Archive by date range.
- Hide archived records from ordinary history views.
- Retain archive data for reports.
- Allow archive searches.
- Allow restoration.
- Preserve record identifiers.

Archiving must not alter nutritional values.

---

# 14. BACKUPS AND RECOVERY

## FR-019: Manual JSON Backup

Priority: P0

Provide user-initiated full backup.

Include:

- Food library
- Saved meals
- Favorites
- Food history
- Nutritional snapshots
- Custom portions
- User preferences
- Archive status
- Database schema version

Example backup filename:

FoodTracker_Backup_2026-12-18_1314.json

Use the device's current local date and time.

Requirements:

- Save through device file interface.
- Validate exported data.
- Include backup version information.
- Display last successful backup date.
- Warn that local browser storage is not permanent backup.

## FR-020: JSON Restoration

Priority: P0

Restoration process:

1. Read selected backup.
2. Validate JSON structure.
3. Validate schema compatibility.
4. Verify record references and identifiers.
5. Display backup details.
6. Request confirmation.
7. Restore transactionally.
8. Report success or failure.

Existing data must not be destroyed by failed import.

For V1.0:

Restore replaces the current dataset only after
successful validation and explicit confirmation.

Merge-based restoration is deferred.

## FR-021: Future Cloud Backup

Priority: P2

Cloud backup is excluded from V1.0.

Potential future providers:

- Google Drive
- OneDrive

Future capabilities:

- Optional authentication
- Encrypted backup storage
- User-controlled scheduled backups
- Cloud restoration

Cross-device synchronization is a separate future feature.

Do not implement cloud authentication in V1.0.

---

# 15. SECURITY AND PRIVACY

## SEC-001: Access Control

Priority: P0

Rely on device security.

Do not require:

- Application PIN
- Password
- Biometric authentication
- User account

Open directly to the dashboard.

## SEC-002: Privacy

- No advertising.
- No analytics by default.
- No selling user information.
- No unnecessary permissions.
- No automatic uploads.
- No transmission of personal records without authorization.

Warn before exporting personal data.

## SEC-003: External Integrations

Future API integrations must:

- Protect credentials.
- Use HTTPS.
- Avoid embedding private API keys in client code.
- Inform users when external data access is required.
- Handle network failures gracefully.

V1.0 does not depend on external nutritional APIs.

---

# 16. PROGRESSIVE WEB APP REQUIREMENTS

## PWA-001: Installation

Priority: P0

Provide:

- Web app manifest
- Application name
- Application icons
- Standalone display mode
- HTTPS deployment
- Service worker
- iPhone Home Screen installation instructions

## PWA-002: Offline Operation

Priority: P0

Offline capabilities include:

- Launching the application
- Viewing existing entries
- Creating food entries
- Editing entries
- Accessing favorites
- Accessing saved meals
- Searching the personal food library
- Viewing nutritional summaries

## PWA-003: Persistence

Food records remain available after:

- App closure
- App reopening
- Page refresh
- Device restart
- Internet disconnection

Subject to device and browser storage limitations.

Provide backup guidance because local browser storage
may be cleared or lost.

---

# 17. DATA MODEL

The development agent shall design a normalized logical
data model supporting at least:

Foods:
Personal food library.

Nutrients:
Nutritional definitions.

FoodNutrients:
Nutritional values associated with foods.

Portions:
Standard and custom servings.

SavedMeals:
Reusable meal definitions.

SavedMealItems:
Ingredients and quantities.

FoodLogEntries:
Historical consumption events.

EntryNutrientSnapshots:
Historical nutritional integrity.

Favorites:
User-preferred foods.

DailyLogStatus:
Day completeness states.

Settings:
Application preferences.

### Mandatory Data Rules

1. Stable unique identifiers
2. Referential integrity
3. Schema versioning
4. Safe migrations
5. Transactional updates
6. Immutable historical snapshots unless explicitly edited
7. Separate library data from consumption history
8. Missing values distinguishable from zero values
9. Source and verification metadata preserved

The development agent may refine the physical schema.

It may not weaken these integrity requirements.

---

# 18. TECHNICAL ARCHITECTURE

## Recommended Technology Stack

Frontend:
React

Language:
TypeScript

Build System:
Vite

Styling:
Responsive CSS

Database:
IndexedDB

Offline Support:
Service Worker

Installation:
PWA Manifest

Export:
JSON and CSV

Hosting:
HTTPS Static Hosting

### Architectural Principles

- Modular code
- Minimal dependencies
- No mandatory backend
- No paid services
- Local data processing
- Separation of UI and business logic
- Testable nutritional calculations
- Maintainable database schema

The development agent may suggest alternatives but must
explain them before modifying the architecture.

---

# 19. DEFERRED FEATURES

## Version 1.1

- Barcode scanning
- Optional meal photography
- Logical archiving interface
- Advanced nutritional charts
- Frequency analysis
- Historical comparisons
- Native keyboard dictation compatibility testing

### Meal Photography

When implemented:

- Allow camera capture.
- Allow existing photo selection.
- Store images locally.
- Associate images with food logs.
- Display thumbnails.
- Allow deletion.
- Compress images appropriately.
- Support backup with or without photos.

No automatic image analysis.

## Version 1.2

- Nutrition-label photography
- OCR extraction
- Expanded food identification
- Optional external food databases

Automatically extracted data must be editable
and confirmed before entering the food library.

## Future Releases

- Optional nutritional goals
- Cloud backup
- Scheduled backups
- Cross-device synchronization
- AI-assisted meal recognition
- Advanced recipe management
- Weight tracking
- Hydration tracking

Deferred features may not be introduced into V1.0
without explicit scope approval.

---

# 20. ACCEPTANCE TESTS

Antigravity shall implement automated tests for core
business logic and perform manual browser verification.

## AT-001: Food Entry

Given:
A valid description containing three known foods.

When:
The user submits the description.

Then:
- Three foods are identified.
- Quantities are correctly parsed.
- Nutrition is correctly calculated.
- Entries are saved.
- Original description is preserved.

## AT-002: Unknown Food

Given:
A food not present in the personal library.

When:
The user enters the food.

Then:
- No nutritional values are invented.
- The food may be manually created.
- Unavailable nutrients remain missing.
- An incomplete entry may be saved.

## AT-003: Portion Conversion

Given:
A food with verified per-100-gram nutrition.

When:
The user logs 50 grams.

Then:
- Nutrients are scaled correctly.
- Units are preserved.
- Rounding is consistent.

## AT-004: Historical Integrity

Given:
A previously logged tortilla.

When:
Its nutritional library record is updated.

Then:
- Historical entry remains unchanged.
- New entries use updated information.
- Historical reporting remains consistent.

## AT-005: Undo

Given:
A successfully saved food entry.

When:
The user activates Undo.

Then:
- Only the relevant entry is reversed.
- Nutritional totals are recalculated.
- Other entries remain unchanged.

## AT-006: Duplicate Prevention

Given:
A user rapidly taps Save multiple times.

When:
One logical transaction is processed.

Then:
- Only one entry is created.

Intentional subsequent entries remain possible.

## AT-007: Incomplete Days

Given:
A day containing only one logged meal.

When:
Weekly reports are generated.

Then:
- The day is partially logged.
- It is not treated as complete.
- Default completed-day averages exclude it.

## AT-008: Backup and Restoration

Given:
A completed backup.

When:
The backup is imported.

Then:
- Records are restored.
- Nutritional snapshots are preserved.
- Record references remain valid.
- Settings are restored.
- No unintended duplicates occur.

## AT-009: Failed Import

Given:
A corrupt backup.

When:
Restoration is attempted.

Then:
- Import fails safely.
- Existing data remains intact.
- User receives a meaningful error.

## AT-010: Offline Operation

Given:
The PWA is installed and initialized.

When:
Internet connectivity is disabled.

Then:
- App opens.
- Foods can be logged.
- History remains available.
- Local searches work.
- Nutritional calculations work.

## AT-011: iPhone Usability

Verify:

- Home Screen launch
- Portrait layout
- Touch controls
- Readability
- Offline data entry
- Local persistence
- Export and import workflows

## AT-012: Missing Nutrients

Given:
One complete nutritional record and another missing sodium.

When:
Daily sodium is calculated.

Then:
- Known sodium contribution is retained.
- Daily total is marked incomplete.
- Missing sodium is not treated as zero.

---

# 21. DEVELOPMENT INSTRUCTIONS FOR ANTIGRAVITY

## Phase 1: Planning

1. Read SPEC.md completely.
2. Identify implementation uncertainties.
3. Review architectural constraints.
4. Propose the data model.
5. Define development sequence.
6. Present an implementation plan.

DO NOT BEGIN IMPLEMENTATION BEFORE PLAN APPROVAL.

## Phase 2: Foundation

Build:

- Application shell
- Navigation
- Maritime theme
- IndexedDB storage
- Database schema
- Service worker
- PWA manifest

## Phase 3: Core Functionality

Build:

- Food library
- Manual food entry
- Text parsing
- Favorites
- Saved meals
- Portion management
- Nutritional calculations
- Historical snapshots

## Phase 4: User Experience

Build:

- Today dashboard
- Smart confirmation
- Undo
- Context-aware search
- Chronological history
- Meal grouping

## Phase 5: Reporting

Build:

- Daily summaries
- Weekly summaries
- Monthly summaries
- Completeness tracking
- CSV export

## Phase 6: Data Protection

Build:

- JSON backup
- JSON restoration
- Import validation
- Transactional restore
- Database migration support

## Phase 7: Validation

Execute:

- Automated calculation tests
- Data integrity tests
- Import/export tests
- Offline tests
- Mobile interface tests
- PWA installation tests

Document failures and correct them.

## Phase 8: Delivery

Provide:

1. Working source code
2. Installation instructions
3. Deployment instructions
4. Test results
5. Known limitations
6. Backup and restoration instructions
7. README documentation

Do not deploy to production without approval.

---

# 22. APPROVED DESIGN DECISIONS

D-001:
Hybrid food entry
Status: APPROVED

D-002:
Multiple identification methods, staged
Status: APPROVED

D-003:
Local-first, optional future cloud backup
Status: APPROVED

D-004:
Manual backups for V1
Status: APPROVED

D-005:
Nutrition tracking first, goals later
Status: APPROVED

D-006:
Comprehensive nutrient storage
Status: APPROVED

D-007:
Hybrid meal organization
Status: APPROVED

D-008:
Precise and everyday portions
Status: APPROVED

D-009:
Text entry now, dictation later
Status: APPROVED

D-010:
Optional meal photos, deferred
Status: APPROVED

D-011:
Progressive disclosure dashboard
Status: APPROVED

D-012:
Smart confirmation
Status: APPROVED

D-013:
Context-aware search
Status: APPROVED

D-014:
Indefinite retention with future archiving
Status: APPROVED

D-015:
Device security only
Status: APPROVED

D-016:
Progressive reporting
Status: APPROVED

D-017:
Minimalist maritime appearance
Status: APPROVED

---

# 23. NON-NEGOTIABLE REQUIREMENTS

1. No invented nutritional information.

2. No silent modification of historical nutritional records.

3. No mandatory internet connection for core functionality.

4. No mandatory cloud account.

5. No paid services required for V1.0.

6. No automatic deletion of historical records.

7. No unapproved feature expansion.

8. No unnecessary complexity.

9. No judgmental nutritional messaging.

10. No production deployment without user authorization.

---

# PROJECT MOTTO

Measure first.
Understand patterns.
Optimize later.

# END SPEC.md