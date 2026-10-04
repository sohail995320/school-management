# Scholar — user guide

## Signing in

Open your school’s web address and enter the email and password provided by the Principal. If you received a temporary password, the system asks you to replace it before entering the workspace. Use at least 12 characters.

The account picture at the top right opens **Change password**. Use **Sign out** at the bottom of the sidebar when finished, especially on a shared computer. Accounts do not have public self-registration. Ask the Principal for account help.

On a phone, tap the menu button at the top left to open navigation. Large tables can scroll sideways without moving the whole page.

## Principal: prepare the school

1. Open **School settings**. Enter the school name, address, contact details, currency and timezone. Upload a PNG, JPEG or WebP logo smaller than 250 KB. Save.
2. Open **Academic setup → Academic years**. Add the academic year’s name and start/end dates.
3. Add **Classes**, then **Sections** for each class. Use display order to arrange classes.
4. Add **Subjects** with unique subject codes.
5. Under **Class subjects**, select the year, class and subject. This defines which subjects belong to a class in that year.
6. Return to **School settings** and select the current academic year.
7. Add teachers in **Teachers**, then create their academic assignments.

Do this before entering attendance, exam marks or fees. Older academic years remain available in filters.

## Principal: teachers and logins

In **Teachers**, choose **Add teacher** and enter a unique employee number, full name, joining date and relevant contact/qualification details. The pencil button edits the record. The status button activates or deactivates it after confirmation.

Under **Academic setup → Teacher assignments**, select teacher, year, class, section and subject. The class subject must already exist. An assignment determines access to attendance, marks and homework. Deactivate obsolete assignments rather than changing their historical relationships.

In **User accounts → Create account**, choose Teacher or Student, find the existing person, and provide a unique login email and temporary password. Creating a contact email in a student/teacher profile does not create a login. Share credentials privately.

**Reset password** ends the user’s existing sessions and requires a change at next login. **Deactivate account** ends access immediately while keeping all records. Deactivating a teacher record also deactivates their teaching assignments; reassign lessons deliberately after reactivation.

## Principal: admissions and students

Use **Admissions → New admission**. Enter the student’s unique admission number, name, birth date, gender, admission date and contact information. If you select year, class and section, the admission is enrolled and activated. Leave the class empty to keep it pending.

An enrollment start date must be inside the academic year and cannot precede admission. The system checks for duplicate admission numbers and matching name/birth-date records.

Use the search box to find a name or admission number. Filter by year, class, section or status. The eye button opens the student profile and enrollment history. The pencil button changes contact and personal details.

For a pending admission, open the profile and select **New enrollment** to place the student in a year, class and section. Then create a Student login in **User accounts**.

Deactivate a student with the status button when access should stop. Academic records and fees are preserved; they are not deleted.

## Principal: promotions, repetition, transfers and leaving

Open **Students → View profile → Enrollment history → Progress** on the active enrollment.

- **Promoted:** choose a different academic year and the new class/section.
- **Repeated:** choose a different academic year but retain the same class.
- **Transferred:** choose a new section/class in the same academic year.
- **Left** or **Inactive:** close the enrollment without creating a new one and stop account access.

Enter the previous enrollment’s end date and, when applicable, the new enrollment’s start date. The new start must follow the old end. Existing attendance or marks prevent an exit date from cutting off recorded history. The target year must be open.

The old enrollment remains visible. Its attendance, marks, results and fees stay connected to it. The same source enrollment cannot be processed twice.

## Principal and Teacher: attendance

Open **Attendance → Daily register** and choose year, class, section and date. The register includes students enrolled on that date.

For each student choose **Present**, **Absent**, **Late** or **Leave**. New entries initially show Present; review the register before saving. Existing entries load their saved status. **Mark all present** is useful before making individual changes. Click **Save attendance** once.

If another person saved the same register while you were editing, you will be asked to reload and review their changes. The failed request does not partially overwrite the class.

Teachers may only use assigned classes, and only change dates inside the correction window configured by the Principal. The Principal may correct older dates in an open year. Future attendance is not allowed. Closed years are read-only for academic entry.

Use **Attendance history** for date ranges, classes, sections and statuses. Students see only their own history.

**Percentage:** `(Present + Late) ÷ (Present + Late + Absent) × 100`. Approved Leave and unrecorded days are excluded. A dash means no counted attendance exists.

## Principal: timetable

Open **Timetable**. Filter the academic year, class and section. Use **Add lesson** or the plus button beside a weekday.

Choose the human-readable class/subject/teacher assignment, day, period name, start and end times, and optional room. Save. The system rejects overlapping lessons for the same teacher or the same class/section. Adjacent lessons are permitted.

Use the pencil to edit a lesson. Remove a lesson with the delete button and confirmation. Teachers see their own timetable; students see the timetable for their current enrollment. Times follow the school’s local timezone.

## Principal: examinations and publication

1. In **Exams & results**, choose **Create examination**.
2. Enter a name, year and class. Review the grade thresholds. A threshold is the minimum percentage for that grade; thresholds must be unique and include 0%.
3. Open the examination and choose **Add subject**. Select a class subject, examination date, maximum marks and passing marks.
4. Have teachers enter each subject’s marks by section. A Principal can also do so.
5. Review the registers and choose **Mark ready**. Every eligible student needs marks or an absent status. Ready locks marks entry.
6. If necessary, use **Reopen draft** to allow corrections before publication.
7. Choose **Publish results** and confirm. Students can then open and print their report cards.

Published report cards preserve school identity, student/class labels, grading and marks as they stood at publication. They are not silently overwritten. For a correction after publication, create a clearly named corrected examination and retain the original history. Explain the correction through a notice as appropriate.

An overall pass requires passing each subject and not being absent. Percentage grades and pass/fail are separate: a high total does not override a failed subject.

## Teacher: marks and homework

Use **My classes & subjects** to review your assignments by year, class and section. Contact the Principal to correct an assignment.

In **Exams & results**, open an assigned examination subject, choose the section and select **Enter marks**. Enter up to two decimal places, between zero and the maximum. Tick **Absent** for a missed examination; its marks become zero. Save the whole register.

Teachers cannot publish results, alter ready/published marks, or enter marks for an unassigned subject. If an earlier edit has changed a register, reload it rather than overwriting someone else’s work.

In **Homework → Create homework**, choose your teaching assignment, add the title and instructions, set a due date and save. Use the pencil to edit your own homework or close it. Students whose enrollment matches the homework group see it. This feature communicates homework; it does not collect submissions or run a full LMS.

## Principal: fee structures and obligations

1. Open **Fees & payments → Fee structures**, or use the **Fee structure** button.
2. Give the fee a name, year, class and amount. Amounts accept two decimal places.
3. Use **Generate fees**, choose the structure, period and due date, and optionally a concession.
4. Leave the student blank to issue the fee to all active students in that class; select one student to issue it individually.
5. Read the confirmation showing how many were created and how many duplicates were skipped.

Changing a structure affects future obligations, not previously issued amounts. A repeated generation request for the same student, structure and period does not create a second fee. The currency is locked once fees have been issued.

## Principal: payments, receipts and reversals

In **Student balances**, search for the student. Review the period, fee, paid amount and outstanding balance. Select **Collect**.

Enter the received amount, date, method and optional reference. A partial payment is allowed. An overpayment is rejected. Select **Record payment**. The receipt opens after the server confirms it. Repeated submission of the same request returns the same receipt.

Use **Print / Save PDF**. Select a printer or choose Save as PDF in the browser dialog. Keep the receipt number for reference.

**Payment history** includes all payments and reversals. Reopen a receipt whenever needed. To correct a mistaken payment, choose **Reverse**, enter a meaningful reason and confirm. The system keeps the original receipt, marks it reversed and restores the balance once. Record a new correct payment if needed. A reversed payment is not proof of payment.

Use the percentage button on an obligation to adjust a concession with a reason. Concessions cannot reduce the fee below valid payments already received.

## Principal: notices, reports and audit

**Noticeboard** supports the whole school, teachers, students, or a particular year/class/section. Set publish and optional expiry dates. Draft and archived notices are hidden from ordinary readers. A published notice scheduled for a future date remains hidden until then.

**Reports** provides student and teacher registers, attendance detail, attendance summaries, published student performance, class performance summaries, payment history/collection and outstanding fees. Apply the relevant year, class, section, search and date filters. For individual attendance or performance, search an exact admission number. Class performance shows the student count, pass/fail counts and average, highest and lowest percentages for each examination and section.

**Export CSV** exports all matching rows up to 10,000; use narrower filters for larger sets. It opens in Excel or other spreadsheet tools. **Print page** prints the current page, clearly identified as such. Reports show the school currency, and reversed transactions contribute zero to net collection.

**Audit history** records important changes with actor, time, record type and before/after information. Use the eye button for details. It cannot be edited through the application.

## Student: your workspace

- **Overview:** class, attendance, published results, current fees, homework and notices.
- **My profile:** your personal details and academic history; corrections go through the Principal.
- **Attendance:** your daily record, date filters and the attendance percentage.
- **Timetable:** lessons for your class and section.
- **Exams & results:** only published report cards belonging to you; open and print one.
- **Homework:** your group’s instructions and due dates.
- **Fees & payments:** your balances, payment history and receipts. Payments are recorded by the Principal.
- **Noticeboard:** announcements relevant to you.

Students cannot edit official attendance, results, fees or administrative records and cannot view another student’s private details.

## Practical help

- **Empty page:** check filters and the selected academic year. A new school starts empty.
- **Permission message:** ask the Principal to review your assignment or enrollment.
- **Changes on another device:** lists refresh about every 30 seconds and when you return to the browser. Open registers are kept stable so unsaved work is not lost.
- **Connection failure:** the page shows a retryable error. Official changes require a working connection; do not assume a failed save succeeded. Payment retries retain their request ID while the payment form stays open.
- **Forgotten password:** teachers and students ask the Principal. Principal recovery is performed on the server as documented in the recovery guide.
- **Leaving the page while editing:** save attendance or marks before moving to another module.
