import { Session } from '../core/api.service';

/** A signed-in User as the server describes them, with rights only where given. */
export function sessionWith(rights: Partial<Session['rights']> = {}): Session {
  return {
    id: 'u-meera',
    username: 'meera',
    role: null,
    rights: {
      dashboard: [],
      'todays-queue': [],
      patients: [],
      prescriptions: [],
      receipts: [],
      'patient-reports': [],
      'all-records': [],
      'medicine-master': [],
      'disease-master': [],
      'report-master': [],
      users: [],
      roles: [],
      'clinic-setup': [],
      ...rights,
    },
  };
}
