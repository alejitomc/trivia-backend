require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const port = process.env.PORT || 3000;

// Configuración base
app.use(cors());
app.use(express.json());

// Configuración de Multer para recibir PDFs o fotos en memoria (límite 10MB)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

// Inicializar la IA de Google
const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Ruta de bienvenida
app.get('/', (req, res) => {
    res.send('¡Hola! El servidor de TRIVIA LEARN está funcionando. 🚀');
});
// Reglas pedagógicas por nivel educativo
const REGLAS_NIVEL = {
    primaria: 'Nivel Primaria (8 a 12 años): Usa vocabulario sencillo y cotidiano, oraciones cortas y conceptos concretos. Opciones incorrectas claras pero educativas.',
    secundaria: 'Nivel Secundaria (13 a 17 años): Usa lenguaje académico escolar estándar, conceptos curriculares de colegio medio y preguntas de comprensión.',
    universitario: 'Nivel Universitario: Usa terminología técnica precisa, exige análisis, relación de conceptos y distractores muy plausibles.',
    experto: 'Nivel Experto / Posgrado: Preguntas de alta complejidad, detalles profundos, casos aplicados y excepciones que pongan a prueba el dominio total del tema.'
};

// RUTA 1: Generar trivia por tema libre
app.get('/api/generar-trivia', async (req, res) => {
    try {
        const tema = req.query.tema || 'Cultura General';
        const dificultad = req.query.dificultad || 'secundaria';
        const reglaNivel = REGLAS_NIVEL[dificultad] || REGLAS_NIVEL.secundaria;
        const cantidadSolicitada = parseInt(req.query.cantidad) || 10;
        const cantidad = Math.min(Math.max(cantidadSolicitada, 5), 20);

        const prompt = `
        Eres el motor backend de una aplicación de trivias.
        Genera exactamente ${cantidad} preguntas de opción múltiple sobre el tema "${tema}".
        Regla de nivel educativo obligatoria: ${reglaNivel}
        Devuelve el resultado ESTRICTAMENTE como un arreglo JSON.
        Estructura requerida para cada pregunta:
        {
          "pregunta": "Texto de la pregunta",
          "opciones": ["Opción 1", "Opción 2", "Opción 3", "Opción 4"],
          "respuesta_correcta": "Texto exacto de la opción correcta",
          "explicacion": "Un párrafo breve (1 o 2 oraciones) con datos extra o contexto que refuerce por qué esa es la respuesta correcta."
        }
        `;

        const model = ai.getGenerativeModel({
            model: "gemini-3.8-flash",
            generationConfig: { responseMimeType: "application/json" }
        });

        const result = await model.generateContent(prompt);
        const triviaJSON = JSON.parse(result.response.text());

        res.json({
            exito: true,
            tema: tema,
            dificultad: dificultad,
            cantidad: triviaJSON.length,
            datos: triviaJSON
        });
    } catch (error) {
        console.error("Error al generar la trivia:", error);
        res.status(500).json({ exito: false, error: error.message });
    }
});

// RUTA 2: Generar trivia desde PDF, Foto o Texto pegado
app.post('/api/generar-trivia-material', upload.single('archivo'), async (req, res) => {
    try {
        const dificultad = req.body.dificultad || 'secundaria';
        const reglaNivel = REGLAS_NIVEL[dificultad] || REGLAS_NIVEL.secundaria;
        const textoPegado = req.body.texto || '';
        const archivo = req.file;
        const cantidadSolicitada = parseInt(req.body.cantidad) || 10;
        const cantidad = Math.min(Math.max(cantidadSolicitada, 5), 20);

        if (!textoPegado && !archivo) {
            return res.status(400).json({ exito: false, error: 'Debes subir un archivo o pegar un texto.' });
        }

        const prompt = `
        Eres un profesor experto creando un examen de estudio.
        Genera exactamente ${cantidad} preguntas de opción múltiple basándote ESTRICTAMENTE en el material proporcionado (texto, PDF o imagen adjunta). No inventes información que no esté en el material.
        Regla de nivel educativo obligatoria: ${reglaNivel}
        Devuelve el resultado ESTRICTAMENTE como un arreglo JSON.
        Estructura requerida para cada pregunta:
        {
          "pregunta": "Texto de la pregunta",
          "opciones": ["Opción 1", "Opción 2", "Opción 3", "Opción 4"],
          "respuesta_correcta": "Texto exacto de la opción correcta",
          "explicacion": "Un párrafo breve (1 o 2 oraciones) con datos extra del material que refuerce por qué esa es la respuesta correcta."
        }
        `;

        const partesContenido = [prompt];

        if (textoPegado) {
            partesContenido.push(`MATERIAL DE ESTUDIO:\n${textoPegado}`);
        }

        if (archivo) {
            partesContenido.push({
                inlineData: {
                    data: archivo.buffer.toString('base64'),
                    mimeType: archivo.mimetype
                }
            });
        }

        const model = ai.getGenerativeModel({
            model: "gemini-3.8-flash",
            generationConfig: { responseMimeType: "application/json" }
        });

        const result = await model.generateContent(partesContenido);
        const triviaJSON = JSON.parse(result.response.text());

        res.json({
            exito: true,
            tema: archivo ? archivo.originalname : 'Material propio',
            dificultad: dificultad,
            cantidad: triviaJSON.length,
            datos: triviaJSON
        });
    } catch (error) {
        console.error("Error procesando material:", error);
        res.status(500).json({ exito: false, error: error.message });
    }
});

// Encender el servidor
app.listen(port, () => {
    console.log(`🚀 Servidor listo en http://localhost:${port}`);
});