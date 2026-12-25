"""«Cosa cucino?»: ricette proposte dall'AI con quello che c'e in casa, prima cio che scade prima. Non scrive nulla."""
from . import ai


def registra(app, ctx) -> None:
    from fastapi import Header, HTTPException
    from pydantic import BaseModel

    class Domanda(BaseModel):
        richiesta: str = ""
        giro: int = 0

    @app.post("/api/ricette")
    def ricette(m: Domanda, x_code: str = Header(None)):
        ctx.check(x_code)
        if not ctx.env("GEMINI_API_KEY"):
            raise HTTPException(503, "Manca la chiave Gemini nelle opzioni dell'app.")
        d = ctx.inv().per_ricette()
        if not d["alimenti"]:
            raise HTTPException(409, "In inventario non c'è niente da cucinare.")
        r = ai.ricette(d["alimenti"], m.richiesta, max(0, min(m.giro, 20)), ctx.env("GEMINI_API_KEY"),
                       ctx.env("GEMINI_MODELLO"), ctx.env("GEMINI_MODELLO_RISERVA"))
        if not r:
            raise HTTPException(502, "L'AI non ha risposto%s." % (" (%s)" % ai.ULTIMO_ERRORE[0] if ai.ULTIMO_ERRORE[0] else ""))
        return {"ricette": r, "scaduti": d["scaduti"], "usati": len(d["alimenti"])}
