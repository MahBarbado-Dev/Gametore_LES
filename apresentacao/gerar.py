"""Gera a apresentação de entrega final (LES) no estilo do deck de referência.

Uso: python apresentacao/gerar.py
Saída: apresentacao/Entrega_Final_LES.pptx

O quadro kanban é desenhado com formas nativas e vem de `conteudo.ETAPAS`:
cada entrega é um snapshot congelado, e os snapshots seguintes herdam os cards
das etapas anteriores. Basta editar o conteúdo e rodar de novo.
"""

import math
import re
import sys
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN, MSO_AUTO_SIZE
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

import conteudo as C

BASE = Path(__file__).resolve().parent
W, H = 13.333, 7.5
M = 0.45
COR = C.PALETA
AZUL, AZUL2 = COR["azul"], COR["azul2"]
VERDE, VERDE2 = COR["verde"], COR["verde2"]
AMBAR, ROXO, TEAL = COR["ambar"], COR["roxo"], COR["teal"]
FUNDO, CARD, CARD2 = COR["fundo"], COR["card"], COR["card2"]
BORDA, TEXTO, SUAVE, FRACO = COR["borda"], COR["texto"], COR["suave"], COR["fraco"]
FONTE = "Calibri"
MONO = "Consolas"

PROBLEMAS = []


# --------------------------------------------------------------------------- #
# utilidades
# --------------------------------------------------------------------------- #
def rgb(hexa: str) -> RGBColor:
    return RGBColor.from_string(hexa.lstrip("#").upper())


def rect(slide, x, y, w, h, fill=None, line=None, lw=0.75,
         shape=MSO_SHAPE.RECTANGLE, dash=None):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill:
        s.fill.solid()
        s.fill.fore_color.rgb = rgb(fill)
    else:
        s.fill.background()
    if line:
        s.line.color.rgb = rgb(line)
        s.line.width = Pt(lw)
        if dash:
            s.line.dash_style = dash
    else:
        s.line.fill.background()
    s.shadow.inherit = False
    s.text_frame.word_wrap = True
    return s


def text(slide, x, y, w, h, paras, anchor=MSO_ANCHOR.TOP, wrap=True,
         margin=0.0):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = wrap
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = Inches(margin)
    tf.margin_top = tf.margin_bottom = 0
    for i, p in enumerate(paras):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = {
            "l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT
        }.get(p.get("align", "l"), PP_ALIGN.LEFT)
        para.space_before = Pt(p.get("before", 0))
        para.space_after = Pt(p.get("after", 0))
        para.line_spacing = p.get("line", 1.0)
        for run in p["runs"]:
            txt, size, color = run[0], run[1], run[2]
            bold = run[3] if len(run) > 3 else False
            italic = run[4] if len(run) > 4 else False
            font = run[5] if len(run) > 5 else FONTE
            r = para.add_run()
            r.text = txt
            r.font.size = Pt(size)
            r.font.bold = bold
            r.font.italic = italic
            r.font.name = font
            r.font.color.rgb = rgb(color)
    return box


def P(runs, align="l", after=0, before=0, line=1.0):
    return {"runs": runs, "align": align, "after": after, "before": before,
            "line": line}


def barra_lateral(slide, cor):
    rect(slide, 0, 0, 0.40, H, cor)


def chip(slide, x, y, label, cor, size=8.5, altura=0.32, largura=None,
         texto_cor="#FFFFFF"):
    largura = largura or max(1.55, len(label) * 0.071 + 0.30)
    rect(slide, x, y, largura, altura, cor)
    text(slide, x + 0.11, y, largura - 0.16, altura,
         [P([(label, size, texto_cor, True)])], anchor=MSO_ANCHOR.MIDDLE)


def cabecalho(slide, eyebrow, titulo, subtitulo, cor, pagina):
    barra_lateral(slide, cor)
    chip(slide, M, 0.22, eyebrow, cor)
    text(slide, M, 0.58, 12.30, 0.62,
         [P([(titulo, 26, TEXTO, True)], line=0.95)])
    text(slide, M, 1.20, 12.30, 0.30,
         [P([(subtitulo, 12, SUAVE)])])
    rect(slide, M, 1.53, 12.43, 0.025, AZUL)
    rodape(slide, pagina)


def rodape(slide, pagina):
    text(slide, M, 7.17, 7.0, 0.22,
         [P([("GameStore · Entrega final — LES", 7.5, "#475569")])])
    text(slide, 12.25, 7.15, 0.62, 0.22,
         [P([(str(pagina), 8, FRACO)], align="r")])


def fundo_slide(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(FUNDO)
    return slide


def imagem(slide, caminho, x, y, w, h, modo="contain", moldura=True):
    if moldura:
        rect(slide, x, y, w, h, "#0B1220", BORDA, 0.9)
    if not caminho or not Path(caminho).exists():
        return False
    iw, ih = Image.open(caminho).size
    if modo == "cover":
        alvo = w / h
        origem = iw / ih
        pic = slide.shapes.add_picture(str(caminho), Inches(x), Inches(y),
                                       Inches(w), Inches(h))
        if origem > alvo:
            corte = (1 - (alvo / origem)) / 2
            pic.crop_left = pic.crop_right = corte
        elif origem < alvo:
            corte = (1 - (origem / alvo)) / 2
            pic.crop_top = pic.crop_bottom = corte
        return True
    escala = min(w / iw, h / ih)
    pw, ph = iw * escala, ih * escala
    slide.shapes.add_picture(str(caminho), Inches(x + (w - pw) / 2),
                             Inches(y + (h - ph) / 2), Inches(pw), Inches(ph))
    return True


def placeholder(slide, x, y, w, h, legenda, sub="área reservada ao print da entrega"):
    rect(slide, x, y, w, h, "#0E1729", BORDA, 1.0, dash=MSO_LINE_DASH_STYLE.DASH)
    bx, by, bw = x + 0.14, y + 0.14, w - 0.28
    rect(slide, bx, by, bw, 0.30, "#131F33", "#25344A", 0.6)
    for i, cor in enumerate(("#EF4444", "#F59E0B", "#22C55E")):
        rect(slide, bx + 0.12 + i * 0.13, by + 0.115, 0.07, 0.07, cor,
             shape=MSO_SHAPE.OVAL)
    rect(slide, bx + 0.58, by + 0.075, min(2.75, bw - 1.0), 0.155, "#0B1220")
    text(slide, bx + 0.66, by + 0.06, 2.4, 0.18,
         [P([("app.gamestore · admin", 6.6, "#64748B", False, False, MONO)])],
         anchor=MSO_ANCHOR.MIDDLE)

    cx = x + w / 2
    cy = y + 0.44 + (h - 0.44) / 2 - 0.10
    rect(slide, cx - 0.62, cy - 0.78, 1.24, 0.84, None, "#3B4A63", 1.2)
    rect(slide, cx - 0.55, cy - 0.71, 1.10, 0.70, "#101B2E")
    rect(slide, cx - 0.05, cy + 0.06, 0.10, 0.20, "#3B4A63")
    rect(slide, cx - 0.30, cy + 0.27, 0.60, 0.045, "#3B4A63")
    text(slide, x + 0.25, cy + 0.52, w - 0.5, 0.30,
         [P([(legenda, 11.5, "#E2E8F0", True)], align="c")])
    text(slide, x + 0.25, cy + 0.84, w - 0.5, 0.26,
         [P([(sub, 8.5, FRACO)], align="c")])


def evidencia(slide, caminho, x, y, w, h, legenda, modo="contain"):
    caminho = Path(caminho)
    if not caminho.suffix:
        for extensao in (".png", ".jpg", ".jpeg"):
            candidato = caminho.with_suffix(extensao)
            if candidato.exists():
                caminho = candidato
                break
    if imagem(slide, caminho, x, y, w, h, modo=modo):
        return
    placeholder(slide, x, y, w, h, legenda)


# --------------------------------------------------------------------------- #
# código
# --------------------------------------------------------------------------- #
TOKEN = re.compile(
    r'("(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|`(?:[^`\\]|\\.)*`)'
    r'|(//.*$)'
    r'|(\b(?:const|let|var|function|return|if|else|for|of|in|new|class|extends'
    r'|implements|abstract|readonly|export|import|from|interface|type|throw'
    r'|await|async|this|true|false|null|undefined)\b)'
    r'|(\b\d+(?:[.,]\d+)?\b)',
    re.M,
)


def _runs_codigo(linha):
    runs, pos = [], 0
    for m in TOKEN.finditer(linha):
        if m.start() > pos:
            runs.append((linha[pos:m.start()], "#E2E8F0", False))
        if m.group(1):
            runs.append((m.group(1), "#7DD3A8", False))
        elif m.group(2):
            runs.append((m.group(2), "#64748B", True))
        elif m.group(3):
            runs.append((m.group(3), "#7CB3FF", False))
        elif m.group(4):
            runs.append((m.group(4), "#F4B860", False))
        pos = m.end()
    if pos < len(linha):
        runs.append((linha[pos:], "#E2E8F0", False))
    return runs or [(" ", "#E2E8F0", False)]


def linhas_codigo(caminho_codigo):
    return Path(caminho_codigo).read_text(encoding="utf-8").rstrip("\n").split("\n")


def altura_codigo(linhas, w, nota=None):
    maior = max(len(l) for l in linhas)
    tamanho = 9.2
    if maior * tamanho * 0.55 / 72 > w - 0.36:
        tamanho = (w - 0.36) * 72 / (maior * 0.55)
    tamanho = max(6.8, tamanho)
    return 0.40 + len(linhas) * tamanho * 1.26 / 72 + (0.52 if nota else 0.10)


def bloco_codigo(slide, x, y, w, h, caminho_codigo, caminho_arquivo, nota=None):
    rect(slide, x, y, w, h, "#0A111F", BORDA, 1.0)
    rect(slide, x, y, w, 0.30, "#131F33", BORDA, 0.6)
    for i, cor in enumerate(("#EF4444", "#F59E0B", "#22C55E")):
        rect(slide, x + 0.14 + i * 0.13, y + 0.11, 0.07, 0.07, cor,
             shape=MSO_SHAPE.OVAL)
    text(slide, x + 0.56, y + 0.01, w - 0.7, 0.28,
         [P([(caminho_arquivo, 7.6, "#7C8BA1", False, False, MONO)])],
         anchor=MSO_ANCHOR.MIDDLE)

    linhas = linhas_codigo(caminho_codigo)
    corpo_y = y + 0.40
    corpo_h = h - 0.40 - (0.52 if nota else 0.10)
    maior = max(len(l) for l in linhas)
    tamanho = 9.2
    if maior * tamanho * 0.55 / 72 > w - 0.36:
        tamanho = (w - 0.36) * 72 / (maior * 0.55)
    tamanho = max(6.8, min(tamanho, 9.2, corpo_h * 72 / (len(linhas) * 1.26)))
    paras = [P(_runs_codigo(l), after=0, line=1.0) for l in linhas]
    for p in paras:
        p["runs"] = [(t, tamanho, c, b, i, MONO) for (t, c, b, i) in
                     [(r[0], r[1], r[2], False) for r in p["runs"]]]
    text(slide, x + 0.18, corpo_y, w - 0.32, corpo_h, paras)

    if nota:
        rect(slide, x + 0.14, y + h - 0.46, w - 0.28, 0.015, "#22324A")
        text(slide, x + 0.18, y + h - 0.42, w - 0.32, 0.36,
             [P([("▸ ", 8, VERDE2, True), (nota, 8.2, "#A9B8CC")])],
             anchor=MSO_ANCHOR.MIDDLE)


# --------------------------------------------------------------------------- #
# tabela
# --------------------------------------------------------------------------- #
def _borda_celula(cell, cor="334155", largura=6350):
    tcPr = cell._tc.get_or_add_tcPr()
    for tag in ("a:lnL", "a:lnR", "a:lnT", "a:lnB"):
        for e in tcPr.findall(qn(tag)):
            tcPr.remove(e)
    for tag in ("a:lnB", "a:lnT", "a:lnR", "a:lnL"):
        ln = tcPr.makeelement(qn(tag), {"w": str(largura), "cap": "flat",
                                        "cmpd": "sng", "algn": "ctr"})
        fill = ln.makeelement(qn("a:solidFill"), {})
        clr = fill.makeelement(qn("a:srgbClr"), {"val": cor})
        fill.append(clr)
        ln.append(fill)
        dash = ln.makeelement(qn("a:prstDash"), {"val": "solid"})
        ln.append(dash)
        tcPr.insert(0, ln)


def celula(cell, runs, fill, align="l", margem=0.08):
    cell.fill.solid()
    cell.fill.fore_color.rgb = rgb(fill)
    cell.margin_left = cell.margin_right = Inches(margem)
    cell.margin_top = cell.margin_bottom = Inches(0.03)
    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf = cell.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER,
                   "r": PP_ALIGN.RIGHT}[align]
    for txt, size, color, bold in runs:
        r = p.add_run()
        r.text = txt
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.name = FONTE
        r.font.color.rgb = rgb(color)
    _borda_celula(cell)


# --------------------------------------------------------------------------- #
# slides
# --------------------------------------------------------------------------- #
def slide_capa(prs):
    s = fundo_slide(prs)
    barra_lateral(s, AZUL)
    text(s, 8.55, 0.55, 4.35, 3.6,
         [P([("05", 230, "#16233B", True)], align="r", line=0.9)])
    text(s, 9.55, 4.05, 3.30, 0.30,
         [P([("ETAPAS ENTREGUES", 9, "#6B8CBF", True)], align="r")])

    chip(s, 0.80, 1.02, "LABORATÓRIO DE ENGENHARIA DE SOFTWARE", AZUL, 8.5,
         largura=3.55)
    text(s, 0.80, 1.48, 9.2, 0.90,
         [P([(C.META["titulo"], 50, TEXTO, True)], line=0.95)])
    text(s, 0.80, 2.55, 9.4, 0.50,
         [P([(C.META["subtitulo"], 23, AZUL2)])])
    text(s, 0.80, 3.18, 9.4, 0.36,
         [P([(C.META["descricao"], 11.5, SUAVE)])])
    rect(s, 0.80, 3.92, 7.4, 0.025, AZUL)

    metadados = [
        ("DATA", C.META["data"]),
        ("CURSO", C.META["curso"]),
        ("AUTOR", C.META["autor"]),
    ]
    for i, (rotulo, valor) in enumerate(metadados):
        y = 4.22 + i * 0.44
        text(s, 0.80, y, 1.0, 0.26, [P([(rotulo, 8, FRACO, True)])])
        text(s, 1.85, y - 0.025, 6.8, 0.30, [P([(valor, 11.5, "#E2E8F0")])])

    text(s, 0.80, 6.55, 8.0, 0.26,
         [P([("Do primeiro carrinho ao assistente que aprende com o histórico.",
              9.5, "#51648A", False, True)])])


def slide_visao(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "VISÃO GERAL · ESCOPO DA ENTREGA",
              "Cinco entregas, um sistema só",
              "Cada etapa agregou uma capacidade nova ao mesmo produto, sem reescrever o que já funcionava.",
              AZUL, pagina)
    rect(s, 0.85, 1.78, 11.65, 0.02, "#243449")
    for i, et in enumerate(C.ETAPAS):
        x = 0.55 + i * 2.47
        cx = x + 1.16
        rect(s, cx - 0.09, 1.69, 0.18, 0.18, et["cor"], shape=MSO_SHAPE.OVAL)
        rect(s, x, 1.98, 2.32, 2.86, CARD, "#26364D", 0.8)
        text(s, x + 0.18, 2.10, 1.0, 0.36, [P([(f"{et['n']:02d}", 21, et["cor"], True)])])
        text(s, x + 0.18, 2.56, 1.98, 0.52,
             [P([(et["titulo"], 11.5, TEXTO, True)], line=0.95)])
        text(s, x + 0.18, 3.10, 1.98, 0.80,
             [P([(et["resumo"], 8.8, SUAVE)], line=1.02)])
        text(s, x + 0.18, 3.60, 1.98, 0.26,
             [P([(et["palavras"], 7.4, AZUL2, True)])])
        rect(s, x + 0.18, 4.34, 0.94, 0.26, "#0F2A1D")
        text(s, x + 0.18, 4.34, 0.94, 0.26,
             [P([("ENTREGUE", 7, VERDE2, True)], align="c")], anchor=MSO_ANCHOR.MIDDLE)
    rect(s, M, 5.22, 12.43, 0.64, CARD, "#26364D", 0.8)
    text(s, M + 0.22, 5.22, 12.0, 0.64,
         [P([("Escopo final  ", 10, SUAVE),
             ("5/5 etapas", 11, TEXTO, True),
             ("   ·   41 cards concluídos   ·   234 pedidos no seed   ·   57 testes unitários",
              10, SUAVE)])], anchor=MSO_ANCHOR.MIDDLE)
    text(s, M, 6.12, 12.43, 0.5,
         [P([("A linha do tempo mostra a ordem de entrega; os quadros kanban das próximas páginas "
              "registram o estado do trabalho ao fim de cada etapa.", 9.5, FRACO)])])


def slide_numeros(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "O PROJETO EM NÚMEROS",
              "Escala real, não maquete",
              "Massa de dados e cobertura construídas para demonstrar o sistema funcionando de ponta a ponta.",
              AZUL, pagina)
    dados = [
        ("30", "jogos no catálogo", "10 por plataforma, 3 sem estoque"),
        ("234", "pedidos no seed", "162 ENTREGUE em 18 meses"),
        ("41", "cards entregues", "5 etapas concluídas"),
        ("57", "testes unitários", "7 suítes, 100% aprovados"),
        ("18", "cenários E2E", "execução registrada em 06/11"),
    ]
    for i, (valor, rotulo, desc) in enumerate(dados):
        x = 0.55 + i * 2.47
        rect(s, x, 1.80, 2.32, 2.20, CARD, "#26364D", 0.8)
        text(s, x + 0.20, 1.94, 1.9, 0.80, [P([(valor, 44, TEXTO, True)], line=0.9)])
        text(s, x + 0.20, 2.74, 1.95, 0.46,
             [P([(rotulo, 10.5, AZUL2, True)], line=0.95)])
        text(s, x + 0.20, 3.20, 1.95, 0.70,
             [P([(desc, 8.8, SUAVE)], line=1.04)])

    total = sum(len(e["cards"]) for e in C.ETAPAS)
    text(s, M, 4.22, 8.0, 0.24,
         [P([(f"{total} cards entregues, por etapa", 8.5, SUAVE, True)])])
    x, largura = M, 12.43
    for et in C.ETAPAS:
        frac = len(et["cards"]) / total
        wseg = largura * frac
        rect(s, x, 4.52, wseg - 0.05, 0.44, et["cor"])
        text(s, x, 4.52, wseg - 0.05, 0.44,
             [P([(f"E{et['n']} · {len(et['cards'])}", 8.8, "#FFFFFF", True)],
                align="c")], anchor=MSO_ANCHOR.MIDDLE)
        x += wseg

    rect(s, M, 5.24, 12.43, 1.15, "#12203A", "#26364D", 0.8)
    text(s, M + 0.24, 5.36, 11.9, 0.42,
         [P([("Tudo reproduzível.", 11.5, TEXTO, True),
             ("  npm run db:reset reconstrói a base de demonstração; o seed acompanha o mês corrente.",
              10, SUAVE)])])
    text(s, M + 0.24, 5.86, 11.9, 0.40,
         [P([("Números do seed e das execuções registradas em docs/es3/evidencias.",
              8.8, FRACO)])])


def slide_arquitetura(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "ARQUITETURA · STACK",
              "Da tela ao banco, com uma camada de IA ao lado",
              "Monorepo com frontend e API separados; o recomendador treina dentro da API e o LLM apenas conversa.",
              AZUL, pagina)
    camadas = [
        ("Apresentação", "React 19 · TypeScript · Vite",
         "Catálogo, carrinho, checkout, perfil, área administrativa e assistente.",
         "web/src/pages · components"),
        ("API", "Express 5 · Zod · JWT",
         "Rotas REST, validação de entrada e autorização por perfil.",
         "api/src/routes · services"),
        ("Dados", "Prisma 6 · SQLite",
         "18 modelos, migrations versionadas e seed reproduzível.",
         "api/prisma"),
        ("Qualidade", "Playwright · node:test",
         "Cenários E2E pela interface real e testes puros de regra de negócio.",
         "tests · docs/es3/evidencias"),
        ("Inteligência", "Gemini · modelo local",
         "LLM para a conversa; regressão logística treinada no servidor para o ranking.",
         "api/src/services"),
    ]
    for i, (nome, tech, desc, caminho) in enumerate(camadas):
        y = 1.66 + i * 1.05
        rect(s, M, y, 12.43, 0.95, CARD, "#26364D", 0.8)
        text(s, M + 0.20, y + 0.10, 0.55, 0.24,
             [P([(f"{i + 1:02d}", 9, AZUL, True)])])
        text(s, M + 0.72, y + 0.09, 2.55, 0.32,
             [P([(nome, 13, TEXTO, True)])])
        text(s, M + 0.72, y + 0.47, 2.55, 0.28,
             [P([(tech, 9, AZUL2, False, False, MONO)])])
        text(s, M + 3.42, y + 0.09, 5.55, 0.78,
             [P([(desc, 10, SUAVE)], line=1.02)], anchor=MSO_ANCHOR.MIDDLE)
        text(s, 9.60, y + 0.10, 3.05, 0.32,
             [P([(caminho, 7.8, "#8FA3BF", False, False, MONO)], align="r")])


# --------------------------------------------------------------------------- #
# kanban
# --------------------------------------------------------------------------- #
def _card_concluido(s, x, y, w, h, tag, titulo, detalhe):
    rect(s, x, y, w, h, "#0F172A", BORDA, 0.7)
    rect(s, x + 0.10, y + 0.075, 0.055, 0.055, VERDE2, shape=MSO_SHAPE.OVAL)
    text(s, x + 0.20, y + 0.045, w - 0.28, 0.18,
         [P([(tag.upper() + "  ", 6.4, C.TAGS.get(tag, AZUL2), True),
             (titulo, 7.8, TEXTO, True)])])
    text(s, x + 0.20, y + 0.205, w - 0.28, 0.17,
         [P([(detalhe, 6.9, SUAVE)])])


def _card_grupo(s, x, y, w, h, etapa_n, qtd):
    rect(s, x, y, w, h, "#142238", "#2B3B52", 0.7)
    text(s, x + 0.12, y, w - 0.24, h,
         [P([(f"Etapa {etapa_n}", 7.6, VERDE2, True),
             (f"  ·  {qtd} cards concluídos", 7.4, SUAVE)])],
         anchor=MSO_ANCHOR.MIDDLE)


def _card_backlog(s, x, y, w, h, etapa):
    rect(s, x, y, w, h, "#1A2338", "#2B3B52", 0.7)
    text(s, x + 0.12, y + 0.08, w - 0.24, 0.18,
         [P([(f"ETAPA {etapa['n']}", 6.4, AMBAR, True)])])
    text(s, x + 0.12, y + 0.26, w - 0.24, 0.24,
         [P([(etapa["titulo"], 8.2, TEXTO, True)])])
    text(s, x + 0.12, y + 0.50, w - 0.24, h - 0.56,
         [P([(etapa["resumo"], 6.8, SUAVE)], line=1.0)])


def _kpi_painel(s, x, y, w, h, valor, rotulo, cor):
    rect(s, x, y, w, h, "#0F172A")
    text(s, x + 0.12, y + 0.04, w - 0.2, 0.32,
         [P([(valor, 18, cor, True)], line=0.9)])
    text(s, x + 0.12, y + 0.36, w - 0.2, 0.24,
         [P([(rotulo, 7.0, SUAVE)])])


def slide_kanban(prs, etapa, pagina):
    n = etapa["n"]
    s = fundo_slide(prs)
    cabecalho(s, f"GESTÃO ÁGIL · SNAPSHOT DA ENTREGA {n}",
              f"Quadro Kanban — após a Etapa {n}",
              f"Visão congelada ao fim da {n}ª entrega. {etapa['kanban_nota']}",
              VERDE, pagina)

    bx, by, bw, bh = M, 1.62, 7.95, 5.40
    alto_col = bh - 0.36
    colunas = [
        ("BACKLOG", AMBAR, 2.02),
        ("EM ANDAMENTO", AZUL, 1.70),
        ("CONCLUÍDO", VERDE, 3.97),
    ]
    xs, cursor = [], bx
    for _, _, larg in colunas:
        xs.append(cursor)
        cursor += larg + 0.12

    restantes = [e for e in C.ETAPAS if e["n"] > n]
    grupos = [e for e in C.ETAPAS if e["n"] < n]
    total_cards = sum(len(e["cards"]) for e in C.ETAPAS if e["n"] <= n)
    for i, (nome, cor, larg) in enumerate(colunas):
        x = xs[i]
        rect(s, x, by, larg, bh, CARD, "#2A3A50", 0.8)
        rect(s, x, by, larg, 0.34, cor)
        if i == 0:
            rotulo_col = (f"{nome} ({len(restantes)} etapa{'s' if len(restantes) != 1 else ''})"
                          if restantes else f"{nome} (vazio)")
        elif i == 2:
            rotulo_col = f"{nome} ({total_cards} cards)"
        else:
            rotulo_col = f"{nome} (0)"
        text(s, x + 0.10, by, larg - 0.2, 0.34,
             [P([(rotulo_col, 7.8, "#FFFFFF", True)])],
             anchor=MSO_ANCHOR.MIDDLE)

    # backlog
    x0 = xs[0]
    for j, et in enumerate(restantes):
        _card_backlog(s, x0 + 0.08, by + 0.46 + j * 0.94, 2.02 - 0.16, 0.86, et)
    if not restantes:
        rect(s, x0 + 0.10, by + 0.50, 2.02 - 0.20, 1.10, None, "#2F4058", 1.0,
             dash=MSO_LINE_DASH_STYLE.DASH)
        text(s, x0 + 0.14, by + 0.50, 2.02 - 0.28, 1.10,
             [P([("Backlog vazio", 8, VERDE2, True)], align="c"),
              P([("todas as etapas entregues", 7, SUAVE)], align="c")],
             anchor=MSO_ANCHOR.MIDDLE)

    # em andamento
    x1 = xs[1]
    rect(s, x1 + 0.10, by + 0.50, 1.70 - 0.20, 1.30, None, "#2F4058", 1.0,
         dash=MSO_LINE_DASH_STYLE.DASH)
    text(s, x1 + 0.12, by + 0.50, 1.70 - 0.24, 1.30,
         [P([("Nada em andamento", 7.6, SUAVE, True)], align="c"),
          P([("entrega homologada", 6.8, FRACO)], align="c")],
         anchor=MSO_ANCHOR.MIDDLE)

    # concluído
    x2, larg2 = xs[2], 3.97
    itens = [("grupo", e, None) for e in grupos] + [("novo", None, c) for c in etapa["cards"]]
    disp = alto_col - 0.24
    vao = 0.045
    h_grupo = 0.30
    h_novo = min(0.52, (disp - vao * (len(itens) - 1) - h_grupo * len(grupos)) /
                 max(1, len(etapa["cards"])))
    h_novo = max(0.34, h_novo)
    y = by + 0.44
    for tipo, grupo, card in itens:
        h_card = h_grupo if tipo == "grupo" else h_novo
        if tipo == "grupo":
            _card_grupo(s, x2 + 0.08, y, larg2 - 0.16, h_card, grupo["n"],
                        len(grupo["cards"]))
        else:
            _card_concluido(s, x2 + 0.08, y, larg2 - 0.16, h_card, *card)
        y += h_card + vao

    # painel direito
    px, py, pw, ph = 8.58, 1.62, 4.30, 5.40
    rect(s, px, py, pw, ph, CARD, "#2A3A50", 0.8)
    total = sum(len(e["cards"]) for e in C.ETAPAS if e["n"] <= n)
    kpis = [
        (str(total), "Cards concluídos", "#FFFFFF"),
        ("0", "Em andamento", SUAVE),
        (str(len(restantes)), "Blocos no backlog", AMBAR),
        (f"{n * 20}%", "Escopo entregue", AZUL2),
    ]
    for i, (valor, rotulo, cor) in enumerate(kpis):
        kx = px + 0.16 + (i % 2) * 2.0
        ky = py + 0.16 + (i // 2) * 0.78
        _kpi_painel(s, kx, ky, 1.90, 0.68, valor, rotulo, cor)

    rect(s, px + 0.16, py + 1.78, pw - 0.32, 0.02, "#2F4058")
    text(s, px + 0.16, py + 1.88, pw - 0.32, 0.24,
         [P([(f"ENTREGUE NA ETAPA {n}", 8, VERDE2, True)])])
    itens_painel = etapa["cards"]
    passo = min(0.36, (ph - 2.22) / max(1, len(itens_painel)))
    for i, (tag, titulo, _) in enumerate(itens_painel):
        y = py + 2.18 + i * passo
        text(s, px + 0.16, y, 0.16, passo,
             [P([("▸", 7.5, C.TAGS.get(tag, AZUL2))])], anchor=MSO_ANCHOR.MIDDLE)
        text(s, px + 0.34, y, pw - 0.50, passo,
             [P([(tag + "  ", 6.2, C.TAGS.get(tag, AZUL2), True),
                 (titulo, 7.6, TEXTO)])], anchor=MSO_ANCHOR.MIDDLE)


# --------------------------------------------------------------------------- #
# etapa: implementação e testes
# --------------------------------------------------------------------------- #
def slide_impl(prs, et, pagina):
    s = fundo_slide(prs)
    cabecalho(s, f"ETAPA {et['n']} · IMPLEMENTAÇÃO",
              f"Etapa {et['n']} — {et['titulo']}",
              f"{et['resumo']} Tela da entrega e requisitos que entraram no sistema.",
              et["cor"], pagina)
    chave = f"prints/e{et['n']}-implementacao"
    evidencia(s, BASE / chave, M, 1.62, 7.85, 5.35,
              et["impl"]["print_caption"], modo="contain")
    pares = et["impl"]["bullets"]
    paras = []
    for lab, desc in pares:
        paras.append(P([("▸ ", 12.5, AZUL2, True), (lab, 12.5, AZUL2, True)],
                       after=2))
        paras.append(P([(desc, 10.6, SUAVE)], after=9, line=1.02))
    text(s, 8.52, 1.66, 4.35, 2.60, paras)

    texto_print = et["impl"]["print_look"]
    linhas_print = max(2, math.ceil(len(texto_print) / 64))
    h_painel = 0.62 + linhas_print * 0.19 + 0.10
    y_painel = 5.02
    rect(s, 8.52, y_painel, 4.35, h_painel, "#12203A", "#26364D", 0.8)
    text(s, 8.72, y_painel + 0.13, 3.95, 0.24,
         [P([("O QUE O PRINT MOSTRA", 7.6, AZUL2, True)])])
    text(s, 8.72, y_painel + 0.42, 3.95, h_painel - 0.55,
         [P([(texto_print, 9.2, SUAVE)], line=1.06)])


def slide_testes(prs, et, pagina):
    s = fundo_slide(prs)
    tipo = "TESTES AUTOMATIZADOS" if et["n"] in (1, 3) else "REGRESSÃO & EVIDÊNCIAS"
    cabecalho(s, f"ETAPA {et['n']} · QUALIDADE",
              f"Etapa {et['n']} — {tipo.title().replace('&', 'e')}",
              "Execução registrada, o que foi verificado e o trecho de código que sustenta a entrega.",
              "#0E9A48", pagina)

    valor, rotulo = et["testes"]["stat"]
    text(s, M, 1.60, 1.35, 0.62,
         [P([(valor, 30, VERDE2, True)], line=0.9)])
    text(s, M + 1.30, 1.62, 4.70, 0.58,
         [P([(rotulo, 9.2, SUAVE)], line=1.0)], anchor=MSO_ANCHOR.MIDDLE)

    chave = f"prints/e{et['n']}-testes"
    if et["testes"]["print"]:
        evidencia(s, BASE / et["testes"]["print"], M, 2.36, 6.05, 3.34,
                  et["testes"]["print_caption"], modo="contain")
    else:
        evidencia(s, BASE / chave, M, 2.36, 6.05, 3.34,
                  et["testes"]["print_caption"], modo="contain")

    paras = [P([("▸ ", 8.8, VERDE2, True), (b, 8.8, SUAVE)], after=4, line=1.0)
             for b in et["testes"]["bullets"]]
    text(s, M, 5.82, 6.05, 1.20, paras)

    bloco_x, bloco_y, bloco_w, bloco_h = 6.78, 1.62, 6.10, 5.36
    cod = et["testes"]["codigo"]
    nota = et["testes"].get("padrao")
    linhas = linhas_codigo(BASE / cod["arquivo"])
    altura_ideal = altura_codigo(linhas, bloco_w, nota)
    garantias = et["testes"].get("garantias")
    if garantias and altura_ideal <= bloco_h - 1.34:
        altura = altura_ideal
    else:
        altura = bloco_h
        garantias = None
    bloco_codigo(s, bloco_x, bloco_y, bloco_w, altura, BASE / cod["arquivo"],
                 cod["path"], nota)

    if garantias:
        gy = bloco_y + altura + 0.16
        gh = min(1.22, bloco_h - altura - 0.16)
        rect(s, bloco_x, gy, bloco_w, gh, "#12203A", "#26364D", 0.8)
        text(s, bloco_x + 0.18, gy + 0.10, 3.0, 0.22,
             [P([("SUSTENTAÇÃO EM NÚMEROS", 7.2, VERDE2, True)])])
        topo = 0.24
        larg = (bloco_w - 0.36) / len(garantias)
        for i, (valor, rotulo) in enumerate(garantias):
            gx = bloco_x + 0.18 + i * larg
            text(s, gx, gy + topo, larg - 0.08, 0.36,
                 [P([(valor, 16, TEXTO, True)], line=0.9)])
            text(s, gx, gy + topo + 0.36, larg - 0.08, 0.30,
                 [P([(rotulo, 7.2, SUAVE)], line=0.95)])


def slide_aprende(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "ETAPA 5 · COMO O RECOMENDADOR APRENDE",
              "Do histórico ao ranking, sem treinar na nuvem",
              "O modelo aprende no servidor com o comportamento registrado; o Gemini apenas conversa.",
              "#0E9A48", pagina)
    passos = [
        ("Dados", "Compras não canceladas, quantidades, plataformas, gêneros, preço e avaliações do chat.",
         "pedidos e chat", "matriz de atributos", "base do retreino"),
        ("Rótulo", "Recompra igual ou acima da mediana do cliente conta como preferência positiva.",
         "histórico por cliente", "0 ou 1 por produto", "supervisão implícita"),
        ("Treino", "Regressão logística em TypeScript: 900 épocas, L2 0,0005 e semente fixa.",
         "amostras rotuladas", "pesos versionados", "um modelo por cliente"),
        ("Ranking", "Pesos versionados geram as sugestões e a justificativa; o LLM não escolhe jogos.",
         "pesos e catálogo", "sugestões justificadas", "vitrine do assistente"),
    ]
    for i, (titulo, desc, entra, sai, uso) in enumerate(passos):
        x = 0.55 + i * 3.07
        rect(s, x, 1.66, 2.92, 2.30, CARD, "#26364D", 0.8)
        text(s, x + 0.18, 1.78, 0.8, 0.26, [P([(f"{i + 1:02d}", 9, VERDE2, True)])])
        text(s, x + 0.18, 2.06, 2.55, 0.30, [P([(titulo, 13, TEXTO, True)])])
        text(s, x + 0.18, 2.44, 2.56, 0.86,
             [P([(desc, 9.0, SUAVE)], line=1.05)])
        text(s, x + 0.18, 3.02, 2.56, 0.20,
             [P([("ENTRA  ", 6.4, "#5B7BA6", True), (entra, 7.2, "#CBD5E1")])])
        text(s, x + 0.18, 3.28, 2.56, 0.20,
             [P([("SAI  ", 6.4, "#5B7BA6", True), (sai, 7.2, "#CBD5E1")])])
        text(s, x + 0.18, 3.54, 2.56, 0.20,
             [P([("USO  ", 6.4, "#5B7BA6", True), (uso, 7.2, "#CBD5E1")])])
        if i < 3:
            text(s, x + 2.92, 2.55, 0.15, 0.3,
                 [P([("›", 16, "#3B4A63", True)], align="c")])

    metricas = [
        ("90", "amostras de treino", "3 clientes × 30 jogos"),
        ("38", "positivos", "por recompra, não por clique"),
        ("0,62", "acurácia em amostra", "métrica de demonstração"),
        ("0,86", "AUC em amostra", "ordena melhor que o acaso"),
    ]
    for i, (valor, rotulo, desc) in enumerate(metricas):
        x = 0.55 + i * 3.07
        rect(s, x, 4.16, 2.92, 1.05, "#12203A", "#26364D", 0.8)
        text(s, x + 0.18, 4.22, 1.0, 0.44, [P([(valor, 21, VERDE2, True)], line=0.9)])
        text(s, x + 0.18, 4.66, 2.55, 0.22, [P([(rotulo, 8.2, TEXTO, True)])])
        text(s, x + 0.18, 4.87, 2.55, 0.22, [P([(desc, 7.2, FRACO)])])

    rect(s, M, 5.48, 12.43, 1.05, "#12203A", "#26364D", 0.8)
    text(s, M + 0.22, 5.55, 11.95, 0.42,
         [P([("Aprendizado contínuo.", 10.5, TEXTO, True),
             ("  Cada avaliação útil/não útil entra como atributo, dispara o retreino e incrementa a versão do modelo.",
              9.5, SUAVE)], line=1.0)])
    text(s, M + 0.22, 5.99, 11.95, 0.42,
         [P([("Métricas em amostra, para demonstrar o processo e a evolução entre versões — não são desempenho de produção.",
              8.5, FRACO)])])


def slide_qualidade(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "QUALIDADE · RASTREABILIDADE",
              "Cada etapa com evidência registrada",
              "Testes unitários das regras de negócio somados aos cenários E2E pela interface real.",
              "#0E9A48", pagina)

    rect(s, M, 1.62, 4.30, 5.30, "#0B1220", BORDA, 0.9)
    imagem(s, BASE / "assets/testes-unitarios.png", M + 0.05, 1.67, 4.20, 5.20,
           modo="contain", moldura=False)
    rect(s, M + 0.16, 1.76, 1.62, 0.62, "#04240F")
    text(s, M + 0.16, 1.76, 1.62, 0.40,
         [P([("57/57", 17, VERDE2, True)], align="c")])
    text(s, M + 0.16, 2.13, 1.62, 0.22,
         [P([("testes aprovados", 6.8, "#9FD9B0")], align="c")])

    linhas = [
        ("Etapa", "Cobertura automatizada", "Evidência"),
        ("1 · Pedido", "7 cenários E2E de checkout", "7/7"),
        ("2 · Cliente", "Regressão da suíte da Etapa 1", "7/7"),
        ("3 · Vendas", "Cenários do gráfico + 3 de API", "18/18"),
        ("4 · Pós-venda", "Regressão + validação da API", "409/401"),
        ("5 · IA", "Regressão + validação manual", "ok"),
    ]
    tx, ty, tw = 5.05, 1.70, 7.83
    alturas = [0.46] + [0.58] * 5
    tabela = s.shapes.add_table(len(linhas), 3, Inches(tx), Inches(ty),
                                Inches(tw), Inches(sum(alturas)))
    tb = tabela.table
    tb.first_row = False
    tb.horz_banding = False
    for idx, larg in enumerate((2.05, 3.15, 1.63)):
        tb.columns[idx].width = Inches(larg)
    for i, alt in enumerate(alturas):
        tb.rows[i].height = Inches(alt)
    for i, linha in enumerate(linhas):
        for j, valor in enumerate(linha):
            if i == 0:
                celula(tb.cell(i, j), [(valor, 8.2, SUAVE, True)], "#16233B",
                       "c" if j == 2 else "l")
            elif j == 0:
                celula(tb.cell(i, j), [(valor, 8.6, TEXTO, True)],
                       "#111C31" if i % 2 else "#0F172A")
            elif j == 1:
                celula(tb.cell(i, j), [(valor, 8.4, "#CBD5E1", False)],
                       "#111C31" if i % 2 else "#0F172A")
            else:
                cor = VERDE2 if valor in ("7/7", "18/18") else (
                    "#F4B860" if valor == "409/401" else AZUL2)
                celula(tb.cell(i, j), [(valor, 8.8, cor, True)],
                       "#111C31" if i % 2 else "#0F172A", "c")

    text(s, 5.05, 5.42, 7.83, 0.62,
         [P([("57 testes unitários em 7 suítes · 100% aprovados · 18 cenários E2E na execução registrada.",
              9.8, TEXTO, True)], line=1.02)])
    text(s, 5.05, 5.86, 7.83, 0.76,
         [P([("Evidências arquivadas em docs/es3/evidencias (execuções de 06 a 12/11/2026). "
              "A Etapa 2, 4 e 5 não adicionam testes novos, por orientação da disciplina; a suíte anterior é mantida como regressão.",
              8.6, FRACO)], line=1.04)])


def slide_decisoes(prs, pagina):
    s = fundo_slide(prs)
    cabecalho(s, "DECISÕES DE ENGENHARIA",
              "Quatro escolhas que sustentam o sistema",
              "Trade-offs explícitos, registrados no código e na documentação do projeto.",
              AZUL, pagina)
    itens = [
        ("Um só estado de espera",
         "EM_ABERTO absorveu EM_PROCESSAMENTO: uma única fila de pedidos, com migration que converteu os antigos.",
         "menos estados para testar",
         "migration nos dados antigos"),
        ("Estoque sem overbooking",
         "Reserva de 20 minutos e baixa condicional (stock >= quantidade) dentro da mesma transação.",
         "nunca vende estoque inexistente",
         "reserva expira e volta ao catálogo"),
        ("IA que não inventa jogo",
         "O LLM interpreta e conversa; o ranking vem do modelo local treinado com o histórico do cliente.",
         "sugestão rastreável e barata",
         "ranking depende do histórico"),
        ("Complexidade sob controle",
         "Painéis técnicos do assistente ficam atrás de SHOW_TECHNICAL_PANELS; o código segue disponível.",
         "demonstração limpa para a plateia",
         "exige variável de ambiente"),
    ]
    for i, (titulo, desc, ganho, custo) in enumerate(itens):
        x = 0.45 + (i % 2) * 6.30
        y = 1.70 + (i // 2) * 2.42
        rect(s, x, y, 6.13, 2.24, CARD, "#26364D", 0.8)
        text(s, x + 0.24, y + 0.16, 0.7, 0.24,
             [P([(f"{i + 1:02d}", 9, AZUL, True)])])
        text(s, x + 0.24, y + 0.42, 5.65, 0.32,
             [P([(titulo, 14, TEXTO, True)])])
        text(s, x + 0.24, y + 0.84, 5.62, 0.52,
             [P([(desc, 10, SUAVE)], line=1.06)])
        text(s, x + 0.24, y + 1.36, 5.62, 0.22,
             [P([("GANHO  ", 6.6, VERDE2, True), (ganho, 8.4, "#CBD5E1")])])
        text(s, x + 0.24, y + 1.64, 5.62, 0.22,
             [P([("CUSTO  ", 6.6, AMBAR, True), (custo, 8.4, "#CBD5E1")])])


def slide_fechamento(prs, pagina):
    s = fundo_slide(prs)
    barra_lateral(s, AZUL)
    chip(s, 0.80, 1.02, "ENTREGA FINAL · LES", AZUL, 8.5, largura=2.35)
    text(s, 0.80, 1.50, 9.0, 0.95,
         [P([("Obrigado.", 54, TEXTO, True)], line=0.95)])
    text(s, 0.80, 2.52, 9.2, 0.45,
         [P([("GameStore — cinco etapas, um sistema.", 22, AZUL2)])])
    rect(s, 0.80, 3.18, 7.2, 0.025, AZUL)
    text(s, 0.80, 3.36, 7.4, 0.7,
         [P([("Do carrinho ao assistente que aprende com o histórico: o mesmo produto, "
              "evoluído entrega após entrega.", 11.5, SUAVE)], line=1.05)])

    rect(s, 0.80, 4.32, 5.55, 1.92, CARD, "#26364D", 0.8)
    text(s, 1.00, 4.44, 5.0, 0.24, [P([("PARA DEMONSTRAR", 8, VERDE2, True)])])
    text(s, 1.00, 4.72, 5.1, 1.4,
         [P([("npm install", 9, "#E2E8F0", False, False, MONO)], after=1),
          P([("npm run db:reset", 9, "#E2E8F0", False, False, MONO)], after=1),
          P([("npm run dev", 9, "#E2E8F0", False, False, MONO)], after=6),
          P([("admin@demo.com / Admin@123", 8.6, SUAVE)], after=1),
          P([("cliente@demo.com / Senha@123", 8.6, SUAVE)])])

    rect(s, 6.65, 4.32, 5.55, 1.92, CARD, "#26364D", 0.8)
    text(s, 6.85, 4.44, 5.0, 0.24, [P([("O QUE FICOU PRONTO", 8, AZUL2, True)])])
    text(s, 6.85, 4.72, 5.1, 1.4,
         [P([("5 de 5 etapas  ·  41 cards  ·  18 modelos", 10, TEXTO, True)], after=5),
          P([("Pedido, clientes, análise de vendas, pós-venda e assistente com IA.", 8.8, SUAVE)], after=5),
          P([("57 testes unitários e 18 cenários E2E registrados.", 8.8, SUAVE)])])

    text(s, 0.80, 6.55, 8.5, 0.28,
         [P([(f"{C.META['autor']}  ·  {C.META['curso']}  ·  {C.META['data']}",
              8.6, "#51648A")])])


# --------------------------------------------------------------------------- #
# auditoria e montagem
# --------------------------------------------------------------------------- #
def auditar(prs):
    for idx, slide in enumerate(prs.slides, 1):
        for sh in slide.shapes:
            if sh.left < 0 or sh.top < 0 or sh.left + sh.width > prs.slide_width + 1000 \
                    or sh.top + sh.height > prs.slide_height + 1000:
                PROBLEMAS.append(f"slide {idx}: forma fora do canvas")
            if not sh.has_text_frame:
                continue
            total = 0.0
            for p in sh.text_frame.paragraphs:
                txt = "".join(r.text for r in p.runs)
                if not txt.strip():
                    continue
                maior = max((r.font.size.pt for r in p.runs if r.font.size), default=12)
                cpl = max(1, int((sh.width.inches * 72) / (maior * 0.53)))
                linhas = max(1, math.ceil(len(txt) / cpl))
                total += linhas * maior * 1.28 + (
                    p.space_after.pt if p.space_after else 0)
            if total > sh.height.inches * 72 + 3:
                PROBLEMAS.append(
                    f"slide {idx}: possível estouro ({total:.0f}pt em "
                    f"{sh.height.inches * 72:.0f}pt) :: "
                    f"{sh.text_frame.text[:60]!r}")


def montar():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    slide_capa(prs)
    slide_visao(prs, 2)
    slide_numeros(prs, 3)
    slide_arquitetura(prs, 4)
    pagina = 5
    for et in C.ETAPAS:
        slide_kanban(prs, et, pagina)
        pagina += 1
        slide_impl(prs, et, pagina)
        pagina += 1
        slide_testes(prs, et, pagina)
        pagina += 1
        if et["n"] == 5:
            slide_aprende(prs, pagina)
            pagina += 1
    slide_qualidade(prs, pagina)
    pagina += 1
    slide_decisoes(prs, pagina)
    pagina += 1
    slide_fechamento(prs, pagina)

    prs.core_properties.title = C.META["titulo"]
    prs.core_properties.subject = C.META["subtitulo"]
    prs.core_properties.author = C.META["autor"]
    prs.core_properties.comments = "Gerado por apresentacao/gerar.py"

    auditar(prs)
    destino = BASE / C.META["arquivo"]
    prs.save(destino)
    print(f"ok: {destino} ({len(prs.slides)} slides)")
    if PROBLEMAS:
        print("\nAVISOS DE LAYOUT:")
        for p in PROBLEMAS:
            print(" -", p)
    return 0


if __name__ == "__main__":
    sys.exit(montar())
