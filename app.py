import os
import re
from functools import wraps

from flask import Flask, render_template, request, redirect, url_for, flash, jsonify, session
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
from sqlalchemy import func

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "troque-esta-chave-antes-de-publicar")
database_url = os.environ.get("DATABASE_URL", "sqlite:///desafio.db")
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)
app.config["SQLALCHEMY_DATABASE_URI"] = database_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
db = SQLAlchemy(app)

TURNOS = ["Manhã", "Tarde"]
SERIES = ["6º ano", "7º ano", "8º ano", "9º ano"]

class Student(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    nome = db.Column(db.String(50), nullable=False)
    usuario = db.Column(db.String(24), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    turno = db.Column(db.String(10), nullable=False)
    serie = db.Column(db.String(10), nullable=False)

    scores = db.relationship("Score", backref="student", lazy=True, cascade="all, delete-orphan")

class Score(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("student.id"), nullable=False, index=True)
    mode = db.Column(db.String(12), nullable=False, index=True)
    value = db.Column(db.Float, nullable=False)
    created_at = db.Column(db.DateTime, server_default=func.now(), nullable=False)

def current_student():
    student_id = session.get("student_id")
    return db.session.get(Student, student_id) if student_id else None

def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not current_student():
            if request.path.startswith("/api/"):
                return jsonify({"error": "Faça login para continuar."}), 401
            return redirect(url_for("login"))
        return view(*args, **kwargs)
    return wrapped

@app.context_processor
def inject_student():
    return {"logged_student": current_student()}

@app.route("/")
def index():
    if current_student():
        return render_template("game.html", turnos=TURNOS, series=SERIES)
    return render_template("landing.html")

@app.route("/cadastro", methods=["GET", "POST"])
def register():
    if current_student():
        return redirect(url_for("index"))
    if request.method == "POST":
        nome = request.form.get("nome", "").strip()
        usuario = request.form.get("usuario", "").strip().lower()
        senha = request.form.get("senha", "")
        turno = request.form.get("turno", "")
        serie = request.form.get("serie", "")
        if not nome or len(nome) > 50:
            flash("Digite seu nome (até 50 caracteres).", "error")
        elif not re.fullmatch(r"[a-z0-9_.-]{3,24}", usuario):
            flash("O usuário deve ter 3 a 24 caracteres: letras, números, ponto, _ ou -.", "error")
        elif len(senha) < 8:
            flash("A senha precisa ter pelo menos 8 caracteres.", "error")
        elif turno not in TURNOS or serie not in SERIES:
            flash("Escolha uma turma e uma série válidas.", "error")
        elif Student.query.filter_by(usuario=usuario).first():
            flash("Esse nome de usuário já está em uso.", "error")
        else:
            student = Student(
                nome=nome, usuario=usuario,
                password_hash=generate_password_hash(senha),
                turno=turno, serie=serie
            )
            db.session.add(student)
            db.session.commit()
            session.clear()
            session["student_id"] = student.id
            flash("Cadastro realizado! Bom jogo.", "success")
            return redirect(url_for("index"))
    return render_template("auth.html", page="register", turnos=TURNOS, series=SERIES)

@app.route("/entrar", methods=["GET", "POST"])
def login():
    if current_student():
        return redirect(url_for("index"))
    if request.method == "POST":
        usuario = request.form.get("usuario", "").strip().lower()
        senha = request.form.get("senha", "")
        student = Student.query.filter_by(usuario=usuario).first()
        if student and check_password_hash(student.password_hash, senha):
            session.clear()
            session["student_id"] = student.id
            return redirect(url_for("index"))
        flash("Usuário ou senha incorretos.", "error")
    return render_template("auth.html", page="login", turnos=TURNOS, series=SERIES)

@app.post("/sair")
@login_required
def logout():
    session.clear()
    return redirect(url_for("index"))

@app.get("/api/ranking")
@login_required
def ranking():
    mode = request.args.get("mode", "reflex")
    turno = request.args.get("turno", "")
    serie = request.args.get("serie", "")
    if mode not in ("reflex", "memory") or turno not in TURNOS or serie not in SERIES:
        return jsonify({"error": "Filtro inválido."}), 400

    # Melhor tempo de cada estudante no reflexo; maior nível no jogo de memória.
    best_value = func.min(Score.value) if mode == "reflex" else func.max(Score.value)
    rows = (db.session.query(Student.nome, Student.usuario, best_value.label("best"))
            .join(Score, Score.student_id == Student.id)
            .filter(Student.turno == turno, Student.serie == serie, Score.mode == mode)
            .group_by(Student.id, Student.nome, Student.usuario)
            .order_by(best_value.asc() if mode == "reflex" else best_value.desc())
            .limit(20).all())
    return jsonify([
        {"nome": row.nome, "usuario": row.usuario,
         "value": round(row.best, 0 if mode == "reflex" else 1)}
        for row in rows
    ])

@app.post("/api/score")
@login_required
def save_score():
    data = request.get_json(silent=True) or {}
    mode = data.get("mode")
    value = data.get("value")
    if mode not in ("reflex", "memory"):
        return jsonify({"error": "Modo inválido."}), 400
    try:
        value = float(value)
    except (TypeError, ValueError):
        return jsonify({"error": "Resultado inválido."}), 400
    if mode == "reflex" and not (80 <= value <= 10000):
        return jsonify({"error": "Tempo inválido."}), 400
    if mode == "memory" and not (1 <= value <= 1000 and value.is_integer()):
        return jsonify({"error": "Nível inválido."}), 400
    score = Score(student_id=current_student().id, mode=mode, value=value)
    db.session.add(score)
    db.session.commit()
    return jsonify({"ok": True})

with app.app_context():
    db.create_all()

if __name__ == "__main__":
    app.run(debug=True)
