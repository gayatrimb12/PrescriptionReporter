from flask import (
    Blueprint, render_template, redirect, url_for,
    request, flash, make_response, session, abort
)
from werkzeug.security import generate_password_hash, check_password_hash
from flask_login import login_user, current_user, logout_user
from pathlib import Path
import secrets
import json

from .prescriber import Prescriber
from .patient import Patient
from . import db

auth = Blueprint('auth', __name__)

DATA_DIR = Path(__file__).resolve().parent / "data"
PATIENT_DIR = DATA_DIR / "patients"
PRESCRIBER_DIR = DATA_DIR / "prescribers"
CREATE_FILE = DATA_DIR / "currentCreate.json"


def read_json(path, default):
    if not path.exists():
        return default

    with path.open("r") as f:
        return json.load(f)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with path.open("w") as f:
        json.dump(data, f)


def generate_id(model, directory):
    while True:
        user_id = secrets.randbelow(15000000) + 1

        if (
            not db.session.get(model, user_id)
            and not (directory / f"{user_id}.json").exists()
        ):
            return user_id


# Homepage
@auth.route('/')
def home():
    return redirect(url_for('auth.login'))


# Prescriber login
@auth.route('/prescriber/login')
def login():
    return render_template("prescriberlogin.html")


@auth.route('/prescriber/login', methods=['POST'])
def login_post():
    email = request.form.get('email', '').strip()
    password = request.form.get('password', '')

    user = Prescriber.query.filter_by(email=email).first()

    if not user or not check_password_hash(user.password, password):
        flash('Please check your login details and try again.')
        return redirect(url_for('auth.login'))

    logout_user()
    session['account_type'] = 'prescriber'
    login_user(user, remember=False)

    return redirect(url_for('main.profile'))


# Prescriber signup
@auth.route('/prescriber/signup')
def signup():
    return render_template("prescribersignup.html")


@auth.route('/prescriber/signup', methods=['POST'])
def signup_post():
    email = request.form.get('email', '').strip()
    name = request.form.get('name', '').strip()
    password = request.form.get('password', '')

    if not email or not name or not password:
        flash('Please complete all fields.')
        return redirect(url_for('auth.signup'))

    user = Prescriber.query.filter_by(email=email).first()

    if user:
        flash('This email is already registered.')
        return redirect(url_for('auth.signup'))

    user_id = generate_id(Prescriber, PRESCRIBER_DIR)

    new_user = Prescriber(
        email=email,
        name=name,
        password=generate_password_hash(password),
        id=user_id
    )

    db.session.add(new_user)
    db.session.commit()

    write_json(PRESCRIBER_DIR / f"{user_id}.json", [])

    return redirect(url_for('auth.login'))


# Create patient
@auth.route('/createPatient', methods=['POST'])
def createPatient():

    if not current_user.is_authenticated:
        abort(401)

    if not isinstance(current_user, Prescriber):
        abort(403)

    patient = {
        "name": request.form.get('patient-name'),
        "age": request.form.get('patient-age'),
        "gender": request.form.get('patient-gender'),
        "severity": request.form.get('patient-severity'),
        "records": request.form.get('patient-records'),
        "history": request.form.get('patient-medicine'),
        "family": request.form.get('patient-family-history'),
        "bloodtype": request.form.get('patient-blood-type'),
        "id": generate_id(Patient, PATIENT_DIR)
    }

    patient_id = patient["id"]

    write_json(PATIENT_DIR / f"{patient_id}.json", patient)

    current_ids = read_json(CREATE_FILE, {})

    code = secrets.token_urlsafe(64)

    while code in current_ids:
        code = secrets.token_urlsafe(64)

    current_ids[code] = patient_id
    write_json(CREATE_FILE, current_ids)

    prescriber_file = (
        PRESCRIBER_DIR / f"{current_user.id}.json"
    )

    current_clients = read_json(prescriber_file, [])
    current_clients.append(patient_id)

    write_json(prescriber_file, current_clients)

    return url_for(
        'auth.createClient',
        creationID=code,
        _external=True,
        _scheme='https'
    )


# Patient login
@auth.route('/patient/login')
def clientlogin():
    return render_template("patientlogin.html")


@auth.route('/patient/login', methods=['POST'])
def clientlogin_post():
    user_id = request.cookies.get("id")
    password = request.form.get('password', '')

    user = Patient.query.filter_by(id=user_id).first()

    if not user or not check_password_hash(user.password, password):
        flash('Please check your login details and try again.')
        return redirect(url_for('auth.clientlogin'))

    logout_user()
    session['account_type'] = 'patient'
    login_user(user, remember=False)

    return redirect(url_for('main.form'))


# Patient invitation
@auth.route('/patient/new/<creationID>')
def createClient(creationID):
    current_ids = read_json(CREATE_FILE, {})

    if creationID not in current_ids:
        abort(404)

    user_id = current_ids[creationID]

    session['patient_registration_token'] = creationID

    return render_template(
        "patientregister.html",
        userID=user_id
    )


# Patient registration
@auth.route('/patient/register', methods=['POST'])
def clientregister():
    password = request.form.get('password', '')
    code = session.get('patient_registration_token')

    current_ids = read_json(CREATE_FILE, {})

    if not code or code not in current_ids:
        abort(403)

    user_id = current_ids[code]

    if not password:
        flash('Please enter a password.')
        return redirect(
            url_for('auth.createClient', creationID=code)
        )

    user = db.session.get(Patient, user_id)

    if user:
        return redirect(url_for('auth.clientlogin'))

    new_user = Patient(
        id=user_id,
        password=generate_password_hash(password)
    )

    db.session.add(new_user)
    db.session.commit()

    del current_ids[code]
    write_json(CREATE_FILE, current_ids)

    session.pop('patient_registration_token', None)

    resp = make_response(
        redirect(url_for('auth.clientlogin'))
    )

    resp.set_cookie(
        "id",
        str(user_id),
        secure=True,
        httponly=True,
        samesite="Lax"
    )

    return resp


# Logout
@auth.route('/logout')
def logout():
    logout_user()
    session.pop('account_type', None)
    session.pop('patient_registration_token', None)

    return redirect(url_for('auth.login'))
