import {setGlobalOptions} from "firebase-functions";

// Région alignée sur la base Firestore (multi-région eur3) ; limite de
// conteneurs pour maîtriser les coûts.
setGlobalOptions({maxInstances: 10, region: "europe-west1"});

export {registerUser} from "./handlers/register";
export {requestWithdrawal, adminProcessWithdrawal} from "./handlers/withdrawals";
export {adminSetUserRole, adminSetUserStatus} from "./handlers/admin";
export {
  initiateOnlinePayment,
  cinetpayWebhook,
  waveWebhook,
  requestPaymentRetraction,
  validateMaturedCommissions,
  creditMaturedCommissionsDaily,
  adminProcessRefund,
} from "./handlers/payments";

export {updateMyProfile, setSpendingLimit, getMyAffiliation} from "./handlers/account";
export {processSubscriptions} from "./handlers/subscriptions";
export {runAiTool} from "./handlers/ai";
export {
  adminSaveJob,
  adminSetJobStatus,
  listJobs,
  reportJob,
} from "./handlers/jobs";
export {
  adminUpdatePlatformConfig,
  adminUpdateCountryConfig,
  adminEnsureCountries,
} from "./handlers/config";
export {
  adminSaveMission,
  adminSetMissionStatus,
  submitMissionProof,
  adminReviewSubmission,
} from "./handlers/missions";
