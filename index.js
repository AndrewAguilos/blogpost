import express from "express";
import bodyParser from "body-parser";
import { Pool }from "pg";
import dotenv from "dotenv";
import expressSession from "express-session";


dotenv.config();

const app = express();
const port = 3000;

app.use(bodyParser.urlencoded({extended: true}));
app.use(express.static("public"));
app.set('view engine', 'ejs');

app.use(expressSession({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false
}));

app.use((req, res, next) => {   //This middleware makes session available in all EJS templates
  res.locals.session = req.session;
  next();
});

function requireLogin(req, res, next) {
    if (req.session.authenticated) {
        next();
    } else {
        res.redirect('/login');
    }
}

const pool = new Pool({
    user: process.env.PGUSER,
    host: process.env.PGHOST,
    database: process.env.PGDATABASE,
    password: process.env.PGPASSWORD,
    port: process.env.PGPORT, 
});

app.get('/login',(req, res) => {
    res.render('login');
})

app.post('/login', (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) {
        req.session.authenticated = true;
        res.redirect('/compose');
    } else {
        res.send('Incorrect password');
    }
});

app.get('/', async (req, res) => {
    try{
        const result = await pool.query('SELECT * FROM posts ORDER BY id DESC');
        res.render('index', {posts: result.rows});
    } catch (err) {
        console.error("Error fetching posts:", err);
        res.status(500).send("Server error");
    }
});

app.get('/compose', (req, res)=> {
    if(req.session.authenticated){
        res.render('compose');
    } else {
        res.redirect('/login');
    }
});

app.post('/compose', async (req, res) => {

    if (!req.session.authenticated) {
        return res.status(403).send("Forbidden");
    }

    const { postTitle, postBody } = req.body;

    try {
        await pool.query(
            'INSERT INTO posts (title, content, author_id) VALUES ($1, $2, $3)',
            [postTitle, postBody, req.session.userId]
        );
        res.redirect('/');
    } catch (err) {
        console.error('Error inserting post:', err);
        res.status(500).send('Server error');
    }
});

app.post('/delete/:id', requireLogin, async (req,res) => {
    try{
        await pool.query('DELETE FROM posts WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        console.error("Error deleting post:", err);
        res.status(500).send("Server error");
    }
});

app.get('/edit/:id', requireLogin, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM posts WHERE id = $1', [req.params.id]);
        const post = result.rows[0];
        if (post) {
            res.render('edit', { post });
        } else {
            res.status(404).send("Post not found");
        }
    } catch (err) {
        console.error('Error loading edit form:', err);
        res.status(500).send('Server error');
    }
});

app.post('/edit/:id', requireLogin, async (req, res) => {
    const { postTitle, postBody } = req.body;

    try {
        await pool.query(
            'UPDATE posts SET title = $1, content = $2 WHERE id = $3',
            [postTitle, postBody, req.params.id]
        );
        res.redirect('/');
    } catch (err) {
        console.error('Error updating post:', err);
        res.status(500).send('Server error');
    }
});

app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error('Logout error:', err);
    }
    res.redirect('/');
  });
});


app.listen(port, ()=> {
    console.log(`Listening on port ${port}`);
})