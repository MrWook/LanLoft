Can be done with mermaidJs example in the [live editor](https://mermaid.live/edit#pako:eNplkcFugzAQRH_F2jP5AQ6V0pDk1FNzwxXa2gtYYIyMSdQC_14bU1KpPo1nnsar9QTCSIIUytY8RI3WsVvGO-bPMce2r7G4D8UnOfxgh8PLvFozO0fkNa9Q6xWR1P4yq9yZU05Dr1rTBep7LwpqZpfIZLm_FQ2KZktXucfn5yR_ntlGuUbmkofGgPyv2ZDrsyYykIAmq1FJv4ApQBxcTZo4pF5KtA2HJPr7fkI2xUIOYrT3jR4c9cfSkeUQ0oV3i-_H0Zn3r05A6uxICYy9REeZwsqihrTEdvAuSeWMfYs_IUxXqgqWHx8viSU)

For example this mermaid text

```
flowchart TD
    A[alpha_vs_beta] -->|alpha| E
    B[gamma_vs_delta] -->|delta| E
    C[espilon_vs_zeta] -->|zeta| F
    D[eta_kacka] -->|kacka| F
    E[alpha_vs_delta] -->|alpha| G
    F[zeta_vs_kacka] -->|kacka| G
    G[alpha_vs_kacka]
```

With this config

```
{
  "theme": "dark",
  "flowchart": {
    "curve": "stepAfter"
  }
}
```
