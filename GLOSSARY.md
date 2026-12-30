# Doctor+

A clinic app for running the patient queue, writing prescriptions, recording reports and taking payment.

## Language

**Clinic**:
An independent practice using Doctor+, with its own staff, patients and records that no other clinic can see.
_Avoid_: Tenant, branch

**User**:
A person with one login to Doctor+, who may belong to several Clinics.
_Avoid_: Account

**Disabled User**:
A User who is kept but cannot sign in or do anything until they are enabled again, by an Admin or, for a Manager, by the Doctor who added them.
_Avoid_: Inactive, blocked

**Deleted User**:
A User who has been removed from use but is kept so that past records still show them. An Admin can restore them, and for a Manager so can the Doctor who added them.
_Avoid_: Archived, removed

**Starting password**:
The password a User is given when their login is created, currently the same for every User.
_Avoid_: Default password, common password

**Membership**:
A User's place in one Clinic, carrying the role they hold there. The same User can hold different roles in different Clinics.

**Platform Owner**:
Whoever operates Doctor+ itself: creates each Clinic and its first Admin, and can suspend a Clinic, but has no access to its patient records through the app.
_Avoid_: Super admin

**Admin**:
A person who manages one Clinic's users, roles and setup, and can see but not change its clinical records.
_Avoid_: Super admin, owner

**Role**:
A named set of rights that a User holds. Admin decides what each Role may view, add, edit and delete in each Module. A deleted Role can no longer be given to anyone, but is kept so that past records still show it.

**Module**:
A part of Doctor+ that a Role can be given rights to, such as Patients or Prescriptions.
_Avoid_: Screen, page

**Doctor**:
The Role that treats Patients, and the only one that can write prescriptions.

**Registration no.**:
The number a Doctor is registered to practise under. Every Doctor has one.

**Fee**:
The amount a Doctor charges, recorded on the Doctor. It may be zero or left blank.

**Manager**:
The Role that works a clinic's front desk, including adding Patients. A Manager is added by an Admin or by a Doctor. A Doctor can change only the Managers they added; an Admin can change any.
_Avoid_: Receptionist

**Patient**:
A person a clinic treats, recorded by that clinic and having no login. The same person treated at two clinics is two patients. A Patient's history is visible to every Doctor in that Clinic.

**Disease**:
A named condition in the shared list that a Doctor can pick when treating a Patient. It belongs to one category, and no two Diseases have the same name.
_Avoid_: Diagnosis, illness

**Inactive Disease**:
A Disease that stays in the list but can no longer be picked. Past records still show it.
_Avoid_: Disabled

**Deleted Disease**:
A Disease removed from the list but kept so that past records still show it. It can be restored, and its name cannot be used for another Disease.
_Avoid_: Archived, removed

**Medicine**:
A drug in the shared list that a Doctor can pick when treating a Patient. It belongs to one Medicine category, and no two Medicines have the same name, Strength and Form.
_Avoid_: Drug

**Medicine category**:
The group a Medicine is listed under, by what it is used for, such as Pain Killer, Antibiotics or Diabetes. It may have no Medicines.
_Avoid_: Drug class, type

**Drug class**:
The pharmacological family of a Medicine, such as NSAID. It is not its Medicine category.

**Strength**:
How much of the drug one measure of a Medicine holds, such as 500 mg.
_Avoid_: Dose, dosage

**Form**:
The physical kind of a Medicine: Tablet, Syrup, Capsule, Sachet, Inhaler, Injection, Drops or Cream. It may be left blank.
_Avoid_: Type

**Inactive Medicine**:
A Medicine that stays in the list but can no longer be picked. Past records still show it.
_Avoid_: Disabled

**Deleted Medicine**:
A Medicine removed from the list but kept so that past records still show it. It can be restored, and its name, Strength and Form cannot be used together for another Medicine.
_Avoid_: Archived, removed

**Deleted Medicine category**:
A Medicine category removed from the list but kept. It can be restored. Only one with no Medicines, other than Deleted ones, can be deleted.

**Consent**:
A Patient's agreement, or a parent's or guardian's for a child, to a Clinic keeping their data, given against a particular version of the privacy notice and recorded by a staff member.
_Avoid_: Client, customer
