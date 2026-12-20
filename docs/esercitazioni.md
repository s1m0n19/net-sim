# Le reti di esempio: guida per il docente

**Stato:** descrive gli esempi al 18 dicembre 2026.

Le reti di esempio stanno in `examples/` e si aprono con **Apri**, come qualsiasi file. Questo documento è per chi insegna: dice a che cosa serve ciascuna rete. L'app non lo mostra mai, e i file delle esercitazioni non contengono la soluzione.

Le soluzioni delle esercitazioni non stanno nel repository, che è pubblico: il docente le tiene a parte, nella cartella `riservato/`, che git ignora (D-177). Una rete da usare per una valutazione si prepara fuori dal repository.

| File | A che cosa serve |
| --- | --- |
| `due-pc.netsim.json` | Due PC e un cavo: il primo ping, ARP |
| `lan-switch.netsim.json` | Una LAN con uno switch: la tabella MAC, il flooding |
| `anello-switch.netsim.json` | Tre switch ad anello: la tempesta di broadcast |
| `due-lan-router.netsim.json` | Due LAN e un router: il gateway |
| `tre-reti-due-router.netsim.json` | Tre reti e due router: le rotte statiche |
| `vlan-due-gruppi.netsim.json` | Uno switch diviso in VLAN 10 e 20, da mostrare alla LIM |
| `vlan-esercitazione.netsim.json` | La stessa rete senza VLAN, con la consegna in una nota: da dividere |
| `trunk-due-switch.netsim.json` | Due switch uniti da un trunk 802.1Q che porta le VLAN 10 e 20, da mostrare alla LIM |
| `trunk-esercitazione.netsim.json` | La stessa rete con errori di configurazione, da trovare e correggere |

## Trunk tra due switch (`trunk-due-switch`)

SW1 e SW2, da 24 porte, sono uniti tra le Fa0/24. PC1 (192.168.1.10) e PC3 (192.168.1.12) stanno nella VLAN 10 STUDENTI, sulle Fa0/1; PC2 (192.168.1.11) e PC4 (192.168.1.13) nella VLAN 20 DOCENTI, sulle Fa0/2. Le Fa0/24 sono trunk con la VLAN nativa 1 e le sole VLAN 10 e 20 consentite.

Che cosa mostrare:

- `ping` da PC1 a PC3 risponde, da PC1 a PC4 no: stessa sottorete IP, VLAN diverse;
- con **Passo** e un clic sui pacchetti: l'ARP di PC1 esce senza tag, sul cavo tra gli switch ha la riga «Tag 802.1Q · VLAN 10», verso PC3 è di nuovo senza tag. Negli eventi, «SW1: invia ARP request dalla porta Fa0/24 con tag VLAN 10»;
- su SW1, `show interfaces trunk`: le VLAN consentite (10,20) e quelle consentite e configurate; `show mac address-table` dopo i ping: Fa0/24 compare nella VLAN 10 e nella 20;
- nel pannello dello switch: la porta Fa0/24 «Trunk 802.1Q», e i dettagli con nativa, VLAN consentite e VLAN che passano davvero.
