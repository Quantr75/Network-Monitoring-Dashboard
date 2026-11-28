# Network-Monitoring-Dashboard

A Network Monitoring Dashboard is a web-based tool that continuously checks the health and performance of network devices and services, and shows the results in real time. As networks grow, administrators can't manually check whether every server, router, or service is reachable and responding quickly. Monitoring tools solve this by detecting problems early, often before users notice them.

This project is built with Node.js and Express on the backend and an HTML/JavaScript frontend with Chart.js. Every 5 seconds, the system measures:

Availability: whether each host is reachable, using ICMP ping and TCP port checks.
Latency: how long each host takes to respond, with min, average, and max values.
Packet loss: the percentage of failed checks over time.
Bandwidth usage: live download and upload throughput of the local network interfaces.

The dashboard presents these metrics through status cards, live charts, and a target table. It also raises alerts when a host goes down, recovers, or exceeds a latency threshold. Administrators can add or remove monitored targets directly from the interface.

Objectives:

Apply core networking concepts (ICMP, TCP, latency, packet loss, throughput) in a practical system.
Provide real-time visibility into network performance.
Detect and report network faults automatically.

Technologies: Node.js, Express, systeminformation, Chart.js, HTML/CSS/JavaScript.

I can expand this into a full report section (with objectives, scope, and architecture) or turn it into slides if you need them.
