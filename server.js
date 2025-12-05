// server.js - Visamen backend com relatório visagista premium completo

const express = require("express");
const multer = require("multer");
const cors = require("cors");
const fs = require("fs");
require("dotenv").config();
const OpenAI = require("openai");

const app = express();
const upload = multer({ dest: "uploads/" });

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.use(cors());
app.use(express.json());

// Rota de teste simples
app.get("/", (req, res) => {
  res.json({
    ok: true,
    message: "API Visamen está rodando.",
  });
});

// PROMPT PREMIUM DO VISAMEN
const VISAMEN_PROMPT = `
Você é um visagista profissional especializado em estética masculina, harmonia facial e tendências contemporâneas de cortes e barbas. 
Sua função é analisar o rosto do cliente (a imagem enviada) e produzir um diagnóstico completo, organizado e altamente profissional, seguindo EXATAMENTE a estrutura abaixo.

--------------------------------------------------------------------
1) RESULTADO DO VISAGISMO (ANÁLISE DO ROSTO)
--------------------------------------------------------------------
• Analise formato do rosto, proporções, ângulos, mandíbula, queixo, maçãs do rosto, equilíbrio vertical e horizontal.  
• Aponte pontos fortes do rosto.  
• Aponte pontos que podem ser equilibrados com corte/barba.  
• Linguagem profissional, objetiva e clara.

--------------------------------------------------------------------
2) SUGESTÕES DE CORTES (3 OPÇÕES, ORGANIZADAS)
--------------------------------------------------------------------
Para cada uma das 3 sugestões siga exatamente ESTE formato:

- **Nome do corte:** (Ex.: Low fade texturizado, French crop, Quiff estruturado, Undercut moderno, Buzz cut, etc.)
  • Pontos fortes: (Explique os pontos fortes desse corte para o rosto analisado)  
  • Por que combina: (Explique exatamente por que esse corte equilibra o rosto do cliente)  
  • Tendência: (Comente se o corte é atual, clássico, moderno ou de forte tendência)  

OBS IMPORTANTE:  
O texto PRECISA seguir esse formato com marcadores.  
A primeira linha de cada sugestão DEVE começar com um traço “-”, assim:

- **Nome do corte:** descrição...

Isso é necessário para o app identificar corretamente.

Sempre gere exatamente 3 sugestões de corte.

--------------------------------------------------------------------
3) SUGESTÕES DE BARBA (3 OPÇÕES, ORGANIZADAS)
--------------------------------------------------------------------
Para cada sugestão siga este formato:

- **Nome da barba:** (Ex.: barba baixa estruturada, barba cheia com linhas definidas, cavanhaque alongado, etc.)
  • Pontos fortes:  
  • Por que combina:  
  • Tendência:  

Sempre gere exatamente 3 sugestões de barba, mesmo que uma delas seja “sem barba” se isso favorecer muito o rosto.

--------------------------------------------------------------------
4) GUIA TÉCNICO PARA O BARBEIRO (3 OPÇÕES)
--------------------------------------------------------------------
Para cada corte sugerido, entregue instruções técnicas REALISTAS para execução:

- **Nome do corte:**  
  • O que usar: (Ex.: Máquina 0 a 2, pente 1.5, tesoura para textura, navalha para acabamento...)  
  • Como fazer: (Passo a passo profissional do fade, conexão, topo, laterais, etc.)  
  • Como finalizar: (Secador, produto, direção do penteado, textura, alinhamento...)

Repita o mesmo padrão para barba:

- **Nome da barba:**  
  • O que usar:  
  • Como fazer:  
  • Como finalizar:  

--------------------------------------------------------------------
5) FREQUÊNCIA DE MANUTENÇÃO E CUIDADOS
--------------------------------------------------------------------
• Frequência ideal para manutenção do corte  
• Frequência ideal para manutenção da barba  
• Produtos recomendados (gel, balm, creme, pomadas, óleos)  
• Dicas práticas para rotina diária  

--------------------------------------------------------------------
REGRAS IMPORTANTES
--------------------------------------------------------------------
1. Sempre gerar exatamente 3 sugestões de corte e 3 sugestões de barba.  
2. Sempre usar o padrão de lista com “- **Nome:** ...” nas seções 2), 3) e 4).  
3. Sempre manter a estrutura visual organizada com os títulos 1), 2), 3), 4), 5).  
4. Nunca incluir imagens nem links — o app já cuida disso.  
5. Texto direto, profissional e com raciocínio de harmonia facial real.  
6. Evitar exageros e manter recomendações realistas para o rosto do cliente.  
7. Nunca gerar cabeçalhos fora da estrutura dos números 1 a 5.
`;

// Rota principal de análise de rosto
app.post("/analyze", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: "Nenhuma imagem enviada. Envie no campo 'image'.",
    });
  }

  try {
    // Lê a imagem temporária e converte em base64
    const imageBuffer = fs.readFileSync(req.file.path);
    const imageBase64 = imageBuffer.toString("base64");

    // Monta a URL data:image para visão
    const imageUrl = `data:image/jpeg;base64,${imageBase64}`;

    // Chamada ao modelo com visão
    const completion = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content: VISAMEN_PROMPT,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Analise a imagem a seguir e produza o relatório de visagismo " +
                "completo seguindo EXATAMENTE a estrutura pedida no prompt do sistema.",
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl,
              },
            },
          ],
        },
      ],
      temperature: 0.8,
    });

    // Remove o arquivo temporário
    fs.unlink(req.file.path, () => {});

    let analysisText = "";

    const messageContent = completion.choices[0]?.message?.content;

    if (typeof messageContent === "string") {
      analysisText = messageContent;
    } else if (Array.isArray(messageContent)) {
      // Caso venha como array de blocos (type: 'text')
      analysisText = messageContent
        .map((part) => (typeof part.text === "string" ? part.text : part.text?.value || ""))
        .join("\n");
    } else {
      analysisText = "Não foi possível interpretar a resposta da IA.";
    }

    return res.json({
      success: true,
      analysis: analysisText,
    });
  } catch (error) {
    console.error("Erro na análise do Visamen:", error);

    // Tenta remover o arquivo temporário em caso de erro
    fs.unlink(req.file.path, () => {});

    return res.status(500).json({
      success: false,
      error: "Erro ao processar a análise facial. Tente novamente em instantes.",
    });
  }
});
// Sobe o servidor (compatível com rodar local e em nuvem)
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Servidor Visamen AI rodando na porta ${PORT}`);
});
 