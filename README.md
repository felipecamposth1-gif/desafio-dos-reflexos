# Desafio dos Reflexos — site completo

Projeto com:
- Cadastro e login de estudantes.
- Senhas armazenadas com hash (não em texto puro).
- Perfil com nome, turno (Manhã/Tarde) e série (6º, 7º, 8º ou 9º ano).
- Jogo de reflexo: registra o tempo em milissegundos; menor tempo fica acima.
- Jogo de memória: sequência de cores que aumenta a cada nível; maior nível fica acima.
- Rankings separados por jogo, turno e série.
- Banco de dados SQLite para desenvolvimento. O banco pode ser PostgreSQL em produção.

## 1. Rodar no seu computador

Instale Python 3.10 ou mais recente.

Abra o terminal dentro da pasta do projeto e execute:

```bash
python -m pip install -r requirements.txt
python app.py
```

Depois abra no navegador: http://127.0.0.1:5000

## 2. Publicar como site na internet (Render)

Você precisará de uma conta no GitHub e no Render.

1. Crie um repositório no GitHub e envie todos os arquivos desta pasta.
2. Entre no Render e escolha **New +** → **Web Service**.
3. Conecte o repositório do GitHub.
4. Configure:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
5. Em Environment, crie `SECRET_KEY` com uma sequência longa e aleatória.
6. Para manter os cadastros e rankings permanentemente, crie um banco PostgreSQL no Render e configure a variável `DATABASE_URL` com a URL interna desse banco.
7. Faça o deploy. O Render fornecerá um endereço público para o site.

Não publique usando a chave secreta de exemplo. Não compartilhe senhas de estudantes. Se for usado por uma turma real, peça autorização da escola/responsável e evite coletar dados pessoais desnecessários.

## 3. Como os rankings funcionam

- Reflexo: guarda cada tentativa e mostra o melhor (menor) tempo de cada estudante.
- Memória: guarda o nível alcançado e mostra o maior nível de cada estudante.
- Cada ranking filtra por turno e série. Assim, manhã/tarde e 6º/7º/8º/9º ficam separados.

## 4. Arquivos

- `app.py`: servidor, login, cadastro, banco e API de rankings.
- `templates/`: páginas HTML.
- `static/style.css`: visual.
- `static/game.js`: lógica dos jogos no navegador.
