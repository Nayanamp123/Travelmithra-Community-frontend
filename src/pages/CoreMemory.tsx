const memories = [
  { title: 'Kashmir', category: 'Mountain & lake escapes', image: '/core-memory-kashmir.jpeg' },
  { title: 'UAE group journey', category: 'Shared travel memories', image: '/core-memory-uae.jpg' },
  { title: 'Vietnam', category: 'Culture & coastlines', image: '/vietnam2.jpg' },
  { title: 'Our group journeys', category: 'Shared travel memories', image: '/core-memory-trip.jpg' },
];

export default function CoreMemory() {
  return <section className="core-memory-page"><div className="core-memory-heading"><h1>Places that stay with you</h1><p>Our previous journeys, collected in one place →</p></div><div className="core-memory-grid">{memories.map((memory) => <article className="core-memory-card" key={memory.title}><img src={memory.image} alt={memory.title} /><div className="core-memory-overlay"><span>{memory.category}</span><h2>{memory.title}</h2></div></article>)}</div></section>;
}

