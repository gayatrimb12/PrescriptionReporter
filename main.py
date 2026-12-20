from flask import (
    Blueprint, render_template, redirect, url_for
)
from flask_login import current_user
from pathlib import Path
import json

from . import medication as med
from .prescriber import Prescriber
from .patient import Patient

main = Blueprint('main', __name__)

DATA_DIR = Path(__file__).resolve().parent / "data"


@main.route('/prescriber/dashboard')
def profile():

    if (
        not current_user.is_authenticated
        or not isinstance(current_user, Prescriber)
    ):
        return redirect(url_for('auth.login'))

    user_id = current_user.id

    prescriber_file = (
        DATA_DIR / "prescribers" / f"{user_id}.json"
    )

    patients = []

    if prescriber_file.exists():
        with prescriber_file.open("r") as f:
            patients = json.load(f)

    data = []

    for patient_id in patients:

        patient_file = (
            DATA_DIR / "patients" / f"{patient_id}.json"
        )

        if patient_file.exists():
            with patient_file.open("r") as f:
                data.append(json.load(f))

    return render_template(
        "prescriber.html",
        patientInfo=data
    )


@main.route('/patient')
def form():

    if (
        not current_user.is_authenticated
        or not isinstance(current_user, Patient)
    ):
        return redirect(url_for('auth.clientlogin'))

    user_id = current_user.id

    patient_file = (
        DATA_DIR / "patients" / f"{user_id}.json"
    )

    if not patient_file.exists():
        return "Patient record not found.", 404

    with patient_file.open("r") as f:
        meds = json.load(f)["history"]

    questions = (
        med.medication()
        .getMedication(meds)
        .getQuestions()
    )

    return render_template(
        "patient.html",
        questions=questions
    )
