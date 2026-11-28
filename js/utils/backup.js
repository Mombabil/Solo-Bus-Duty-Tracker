const DAYS_KEY = "busDutyDays";
const WEEKS_KEY = "busDutyWeeks";

const BACKUP_VERSION = 1;

// Récupération des données actuelles
function getBackupData() {
  const days = JSON.parse(localStorage.getItem(DAYS_KEY) || "[]");
  const weeks = JSON.parse(localStorage.getItem(WEEKS_KEY) || "[]");

  if (!Array.isArray(days) || !Array.isArray(weeks)) {
    throw new Error("Les données locales sont invalides.");
  }

  return {
    days,
    weeks,
  };
}

// Création du fichier JSON
function createBackupFile(data) {
  const backup = {
    app: "Solo Bus Duty Tracker",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  const date = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `BusDuty_Backup_${date}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Export manuel
function exportBackup() {
  try {
    const data = getBackupData();

    createBackupFile({
      busDutyDays: data.days,
      busDutyWeeks: data.weeks,
    });

    alert("Sauvegarde exportée avec succès !");
  } catch (error) {
    console.error(error);
    alert("Impossible de créer la sauvegarde.");
  }
}

// Vérification du fichier importé
function validateBackup(backup) {
  if (
    backup.app !== "Solo Bus Duty Tracker" ||
    backup.version !== BACKUP_VERSION ||
    !backup.data ||
    !Array.isArray(backup.data.busDutyDays) ||
    !Array.isArray(backup.data.busDutyWeeks)
  ) {
    throw new Error("Format de sauvegarde invalide.");
  }

  return true;
}

// Import et remplacement intégral
async function importBackup(file) {
  try {
    const content = await file.text();
    const backup = JSON.parse(content);

    validateBackup(backup);

    const confirmation = confirm(
      "ATTENTION !\n\n" +
        "L'importation va remplacer toutes les données actuelles.\n\n" +
        "Une sauvegarde de sécurité sera téléchargée avant le remplacement.\n\n" +
        "Voulez-vous continuer ?",
    );

    if (!confirmation) return;

    // Sauvegarde de sécurité des données existantes
    const currentData = getBackupData();

    createBackupFile({
      busDutyDays: currentData.days,
      busDutyWeeks: currentData.weeks,
    });

    // Conservation des anciennes valeurs pour un éventuel retour arrière
    const oldDays = localStorage.getItem(DAYS_KEY);
    const oldWeeks = localStorage.getItem(WEEKS_KEY);

    try {
      localStorage.setItem(DAYS_KEY, JSON.stringify(backup.data.busDutyDays));

      localStorage.setItem(WEEKS_KEY, JSON.stringify(backup.data.busDutyWeeks));
    } catch (error) {
      // Annulation si l'écriture échoue
      if (oldDays === null) {
        localStorage.removeItem(DAYS_KEY);
      } else {
        localStorage.setItem(DAYS_KEY, oldDays);
      }

      if (oldWeeks === null) {
        localStorage.removeItem(WEEKS_KEY);
      } else {
        localStorage.setItem(WEEKS_KEY, oldWeeks);
      }

      throw error;
    }

    alert("Données restaurées avec succès !");

    // Rechargement de l'application
    window.location.reload();
  } catch (error) {
    console.error(error);
    alert(
      "Erreur lors de l'importation.\n" +
        "Les données actuelles n'ont pas été remplacées.",
    );
  }
}

// Connexion des boutons
const exportBtn = document.getElementById("exportBackup");
const importInput = document.getElementById("importBackup");

exportBtn.addEventListener("click", exportBackup);

importInput.addEventListener("change", (event) => {
  const file = event.target.files[0];

  if (file) {
    importBackup(file);
  }

  // Permet de sélectionner à nouveau le même fichier
  event.target.value = "";
});
